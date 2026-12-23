const auth = window.priestFirebase.auth;
const db = window.priestFirebase.db;

const login = document.querySelector("#adminLogin");
const shell = document.querySelector("#adminShell");
const error = document.querySelector("#adminError");

async function fetchAdminRoleViaRest(user) {
  try {
    const token = await user.getIdToken();
    const response = await fetch(
      `https://firestore.googleapis.com/v1/projects/priest-59e5c/databases/(default)/documents/users/${encodeURIComponent(user.uid)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!response.ok) {
      const body = await response.text();
      return { error: `${response.status} ${response.statusText}`, body };
    }
    const document = await response.json();
    return {
      exists: true,
      role: document.fields?.role?.stringValue || "buyer"
    };
  } catch (error) {
    return { error: error.message };
  }
}

async function requireAdmin(user) {
  if (!user) {
    login.hidden = false;
    shell.hidden = true;
    return;
  }
  let role = "buyer";
  let roleLookupError = null;
  let documentExists = false;
  error.textContent = "Verifying administrator role...";
  try {
    let userDoc;
    for (let attempt = 0; attempt < 3 && !userDoc; attempt += 1) {
      try {
        userDoc = await db.collection("users").doc(user.uid).get({ source: "server" });
      } catch (attemptError) {
        roleLookupError = attemptError.message;
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }
    if (userDoc) {
      documentExists = userDoc.exists;
      role = userDoc.exists ? (userDoc.data().role || "buyer") : "buyer";
    }
  } catch (lookupError) {
    roleLookupError = lookupError.message;
  }

  if (role !== "admin" && roleLookupError) {
    const restRole = await fetchAdminRoleViaRest(user);
    if (restRole.role) {
      role = restRole.role;
      documentExists = true;
      roleLookupError = null;
    } else if (restRole.error) {
      if (restRole.body?.includes("The database (default) does not exist")) {
        roleLookupError = "Cloud Firestore database (default) is not created for project priest-59e5c.";
      } else {
        roleLookupError = `${roleLookupError} REST fallback: ${restRole.error}`;
      }
    }
  }

  if (role !== "admin") {
    login.hidden = false;
    shell.hidden = true;
    if (roleLookupError && (!documentExists || roleLookupError.includes("offline") || roleLookupError.includes("Cloud Firestore database"))) {
      error.textContent = `Could not verify administrator role: ${roleLookupError}`;
      return;
    }
    await auth.signOut();
    if (!documentExists) {
      error.textContent = `Administrator profile not found. Expected users/${user.uid} with role = admin.`;
    } else {
      error.textContent = `This account is role "${role}" and does not have administrator access.`;
    }
    return;
  }
  login.hidden = true;
  shell.hidden = false;
  error.textContent = "";
  loadDashboard();
}

auth.onAuthStateChanged(requireAdmin);

document.querySelector("#adminLoginForm").addEventListener("submit", async event => {
  event.preventDefault();
  error.textContent = "";
  const fields = event.target.querySelectorAll("input");
  const submitButton = event.target.querySelector("button[type='submit']");
  submitButton.disabled = true;
  try {
    await auth.signInWithEmailAndPassword(fields[0].value.trim(), fields[1].value);
  } catch (err) {
    const messages = {
      "auth/invalid-email": "Enter a valid email address.",
      "auth/wrong-password": "The email or password is incorrect.",
      "auth/invalid-credential": "The email or password is incorrect.",
      "auth/invalid-login-credentials": "The email or password is incorrect.",
      "auth/user-not-found": "No account exists for this email.",
      "auth/user-disabled": "This account has been disabled.",
      "auth/operation-not-allowed": "Email and password sign-in is not enabled in Firebase.",
      "auth/too-many-requests": "Too many attempts. Wait a few minutes before trying again.",
      "auth/network-request-failed": "Network error. Check your internet connection."
    };
    error.textContent = messages[err.code] || err.message || "Unable to sign in.";
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector("#adminSignOut").addEventListener("click", () => auth.signOut());

document.querySelectorAll(".admin-nav").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".admin-nav").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    document.querySelectorAll(".admin-view").forEach(view => view.classList.remove("active"));
    document.querySelector(`#${button.dataset.view}View`).classList.add("active");
    document.querySelector("#adminTitle").textContent = button.dataset.view;
  });
});

let dashboardUnsubscribe = [];

async function loadDashboard() {
  dashboardUnsubscribe.forEach(unsubscribe => unsubscribe());
  dashboardUnsubscribe = [];

  try {
    dashboardUnsubscribe.push(db.collection("orders").onSnapshot(snapshot => {
      const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      renderDashboardOrders(orders);
    }, loadError => {
      error.textContent = `Orders could not be loaded: ${loadError.message}`;
    }));

    dashboardUnsubscribe.push(db.collection("users").onSnapshot(snapshot => {
      const users = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      const customers = users.filter(doc => doc.role !== "admin");
      document.querySelector("#metricCustomers").textContent = customers.length;
      renderCustomers(users);
    }, loadError => {
      error.textContent = `Customers could not be loaded: ${loadError.message}`;
    }));

    dashboardUnsubscribe.push(db.collection("products").onSnapshot(snapshot => {
      const products = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      document.querySelector("#metricProducts").textContent = products.length;
      renderProducts(products);
    }, loadError => {
      error.textContent = `Products could not be loaded: ${loadError.message}`;
    }));

    dashboardUnsubscribe.push(db.collection("payments").onSnapshot(snapshot => {
      const payments = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      renderPayments(payments);
    }, loadError => {
      error.textContent = `Payments could not be loaded: ${loadError.message}`;
    }));
  } catch (loadError) {
    error.textContent = `Dashboard data could not be loaded: ${loadError.message}`;
  }
}

function renderDashboardOrders(orders) {
  const revenue = orders
    .filter(order => order.paymentStatus === "paid")
    .reduce((sum, order) => sum + Number(order.amountGhs || order.total || 0), 0);

  document.querySelector("#metricRevenue").textContent = `GH₵${revenue.toLocaleString("en-GH")}`;
  document.querySelector("#metricOrders").textContent = orders.length;

  const sortedOrders = [...orders].sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  document.querySelector("#recentOrders").innerHTML = sortedOrders.slice(0, 8).map(order => `
    <tr><td>${order.reference || order.id}</td><td>${order.status || "pending_payment"}</td><td>GH₵${Number(order.amountGhs || order.total || 0).toLocaleString("en-GH")}</td><td>${order.createdAt?.toDate ? order.createdAt.toDate().toLocaleDateString() : "—"}</td></tr>`).join("") || '<tr><td colspan="4">No orders yet</td></tr>';

  renderAllOrders(sortedOrders);
}

function renderPayments(payments) {
  payments.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  document.querySelector("#adminPayments").innerHTML = payments.map(payment => `
    <tr>
      <td>${payment.reference || payment.id}</td>
      <td>GH₵${Number(payment.amountGhs || 0).toLocaleString("en-GH")}</td>
      <td>${payment.status || "pending"}</td>
      <td>${payment.channel || "—"}</td>
      <td>${payment.verifiedAt?.toDate ? payment.verifiedAt.toDate().toLocaleString() : "—"}</td>
    </tr>`).join("") || '<tr><td colspan="5">No Paystack transactions yet</td></tr>';
}

function renderAllOrders(orders) {
  document.querySelector("#allOrders").innerHTML = orders.map(order => `
    <tr>
      <td>${order.reference || order.id}</td>
      <td>${order.delivery?.email || order.userId || "Guest"}</td>
      <td>GH₵${Number(order.amountGhs || order.total || 0).toLocaleString("en-GH")}</td>
      <td>${order.status || "pending_payment"}</td>
      <td><select class="order-status" data-order-status="${order.id}"><option value="pending_payment">Pending payment</option><option value="paid">Paid</option><option value="processing">Processing</option><option value="shipped">Shipped</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option><option value="refunded">Refunded</option></select></td>
    </tr>`).join("") || '<tr><td colspan="5">No orders yet</td></tr>';

  document.querySelectorAll("[data-order-status]").forEach(select => {
    const order = orders.find(item => item.id === select.dataset.orderStatus);
    select.value = order?.status || "pending_payment";
    select.addEventListener("change", async () => {
      try {
        await db.collection("orders").doc(select.dataset.orderStatus).update({ status: select.value, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
      } catch (updateError) {
        error.textContent = `Could not update order: ${updateError.message}`;
        select.value = order?.status || "pending_payment";
      }
    });
  });
}

function renderCustomers(customers) {
  document.querySelector("#adminCustomers").innerHTML = customers.map(customer => `
    <article class="admin-list-item"><div></div><div><h3>${customer.email || "Customer"}</h3><p>${customer.role || "buyer"} · ${customer.id}</p></div><span>${customer.createdAt?.toDate ? customer.createdAt.toDate().toLocaleDateString() : ""}</span></article>`).join("") || '<p>No customers yet</p>';
}

function renderProducts(products) {
  document.querySelector("#adminProducts").innerHTML = products.map(product => `
    <article class="admin-list-item"><img src="${product.image || ""}" alt=""><div><h3>${product.name}</h3><p>GH₵${product.price} · Stock ${product.quantity ?? 0}</p></div><button type="button" data-delete-product="${product.id}">Delete</button></article>`).join("") || '<p>No products yet</p>';

  document.querySelectorAll("[data-delete-product]").forEach(button => {
    button.addEventListener("click", async () => {
      if (confirm("Delete this product?")) {
        try {
          await db.collection("products").doc(button.dataset.deleteProduct).delete();
        } catch (deleteError) {
          error.textContent = `Could not delete product: ${deleteError.message}`;
        }
      }
    });
  });
}

document.querySelector("#productForm").addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target).entries());
  try {
    await db.collection("products").add({
    name: data.name,
    price: Number(data.price),
    quantity: Number(data.quantity),
    category: data.category,
    image: data.image,
    sizes: data.sizes.split(",").map(size => size.trim()).filter(Boolean),
    featured: Date.now(),
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  });
    event.target.reset();
    error.textContent = "Product added successfully.";
  } catch (createError) {
    error.textContent = `Could not add product: ${createError.message}`;
  }
});
