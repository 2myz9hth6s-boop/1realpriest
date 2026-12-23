const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onRequest } = require("firebase-functions/v2/https");
const { beforeUserCreated } = require("firebase-functions/v2/identity");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const crypto = require("crypto");

initializeApp();
const db = getFirestore();

function paystackRequest(path, secretKey, options = {}) {
  return fetch(`https://api.paystack.co${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
}

exports.onCreateUserProfile = beforeUserCreated(async (event) => {
  const user = event.data;
  if (!user) {
    console.log("No user data found in the trigger event.");
    return;
  }

  await db.collection("users").doc(user.uid).set({
    email: user.email || null,
    displayName: user.displayName || null,
    role: "buyer",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  }, { merge: false });

  console.log(`User document created successfully for UID: ${user.uid}`);
});

async function confirmPayment(reference, secretKey) {
  const response = await paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`, secretKey);
  const verification = await response.json();
  if (!verification.status) throw new HttpsError("failed-precondition", "Paystack verification failed");
  return verification.data;
}

exports.setAdminRole = onCall(async (request) => {
  if (!request.auth?.token?.admin && request.auth?.token?.email !== "1realpriest81@gmail.com") {
    throw new HttpsError("permission-denied", "Administrator access required");
  }
  const uid = String(request.data?.uid || "").trim();
  const isAdmin = request.data?.isAdmin === true;
  if (!uid) throw new HttpsError("invalid-argument", "User ID is required");

  const { getAuth } = require("firebase-admin/auth");
  await getAuth().setCustomUserClaims(uid, { admin: isAdmin });
  await db.collection("users").doc(uid).set({ role: isAdmin ? "admin" : "buyer", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { success: true, uid, isAdmin };
});

exports.initializePayment = onCall({ secrets: ["PAYSTACK_SECRET_KEY"] }, async (request) => {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) throw new HttpsError("failed-precondition", "Paystack secret key is not configured");

  const items = Array.isArray(request.data?.items) ? request.data.items : [];
  const delivery = request.data?.delivery;
  const email = String(delivery?.email || "").trim().toLowerCase();
  if (!items.length || !email) throw new HttpsError("invalid-argument", "Invalid checkout data");

  let amountGhs = 0;
  const normalizedItems = [];
  for (const item of items) {
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) throw new HttpsError("invalid-argument", "Invalid quantity");

    const productDoc = await db.collection("products").doc(String(item.id)).get();
    if (!productDoc.exists) throw new HttpsError("not-found", "A product is no longer available");
    const product = productDoc.data();
    const price = Number(product.price);
    const stock = Number(product.quantity ?? 0);
    if (!Number.isFinite(price) || price < 0) throw new HttpsError("failed-precondition", "Invalid product price");
    if (quantity > stock) throw new HttpsError("failed-precondition", "Insufficient stock");

    amountGhs += price * quantity;
    normalizedItems.push({ id: String(item.id), size: String(item.size || "M"), quantity, price });
  }

  if (amountGhs <= 0) throw new HttpsError("invalid-argument", "Invalid order total");

  const orderRef = db.collection("orders").doc();
  const reference = `PRIEST-${orderRef.id}`;
  await orderRef.set({
    id: orderRef.id,
    reference,
    userId: request.auth?.uid || null,
    items: normalizedItems,
    delivery,
    amountGhs,
    currency: "GHS",
    status: "pending_payment",
    paymentStatus: "pending",
    createdAt: FieldValue.serverTimestamp()
  });

  const callbackUrl = String(request.data?.callbackUrl || "");
  const response = await paystackRequest("/transaction/initialize", secretKey, {
    method: "POST",
    body: JSON.stringify({
      email,
      amount: Math.round(amountGhs * 100),
      currency: "GHS",
      reference,
      callback_url: callbackUrl || undefined,
      metadata: { orderId: orderRef.id, items: normalizedItems }
    })
  });
  const initialization = await response.json();
  if (!response.ok || !initialization.status) {
    await orderRef.update({ status: "cancelled", paymentStatus: "failed", updatedAt: FieldValue.serverTimestamp() });
    throw new HttpsError("failed-precondition", initialization.message || "Paystack initialization failed");
  }

  await db.collection("payments").doc(reference).set({
    reference,
    orderId: orderRef.id,
    amountGhs,
    currency: "GHS",
    status: "pending",
    createdAt: FieldValue.serverTimestamp()
  });

  return { authorizationUrl: initialization.data.authorization_url, reference, orderId: orderRef.id };
});

exports.verifyPayment = onCall({ secrets: ["PAYSTACK_SECRET_KEY"] }, async (request) => {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  const reference = String(request.data?.reference || "");
  if (!secretKey) throw new HttpsError("failed-precondition", "Paystack secret key is not configured");
  if (!reference) throw new HttpsError("invalid-argument", "Payment reference is required");

  const data = await confirmPayment(reference, secretKey);
  if (data.status !== "success") throw new HttpsError("failed-precondition", "Payment was not successful");

  const paymentRef = db.collection("payments").doc(reference);
  const paymentDoc = await paymentRef.get();
  if (!paymentDoc.exists) throw new HttpsError("not-found", "Payment record not found");
  const payment = paymentDoc.data();

  if (payment.status !== "success") {
    await paymentRef.update({
      status: "success",
      verifiedAt: FieldValue.serverTimestamp(),
      paystackStatus: data.status,
      channel: data.channel || null,
      receiptUrl: data.receipt_url || null
    });
    await db.collection("orders").doc(payment.orderId).update({
      status: "paid",
      paymentStatus: "paid",
      paidAt: FieldValue.serverTimestamp()
    });
  }

  return { success: true, reference, orderId: payment.orderId };
});

exports.paystackWebhook = onRequest({ secrets: ["PAYSTACK_SECRET_KEY"] }, async (request, response) => {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  const signature = request.headers["x-paystack-signature"];
  if (!secretKey || typeof signature !== "string") {
    response.status(401).send("Unauthorized");
    return;
  }

  const rawBody = JSON.stringify(request.body);
  const hash = crypto.createHmac("sha512", secretKey).update(rawBody).digest("hex");
  if (signature !== hash) {
    response.status(401).send("Unauthorized");
    return;
  }

  if (request.body?.event === "charge.success") {
    const transaction = request.body.data;
    const reference = String(transaction.reference || "");
    if (reference) {
      await db.collection("payments").doc(reference).set({
        reference,
        status: "success",
        webhookConfirmedAt: FieldValue.serverTimestamp(),
        amountGhs: Number(transaction.amount || 0) / 100,
        currency: transaction.currency || "GHS",
        channel: transaction.channel || null
      }, { merge: true });
      const paymentDoc = await db.collection("payments").doc(reference).get();
      const orderId = paymentDoc.data()?.orderId;
      if (orderId) {
        await db.collection("orders").doc(orderId).update({
          status: "paid",
          paymentStatus: "paid",
          paidAt: FieldValue.serverTimestamp()
        });
      }
    }
  }

  response.status(200).send("OK");
});
