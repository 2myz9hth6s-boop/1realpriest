const auth = window.priestFirebase.auth;
const db = window.priestFirebase.db;

const login = document.querySelector("#adminLogin");
const shell = document.querySelector("#adminShell");
const error = document.querySelector("#adminError");

async function requireAdmin(user) {
  if (!user) {
    login.hidden = false;
    shell.hidden = true;
    return;
  }
  let role = "buyer";
  try {
    const roleLookup = db.collection("users").doc(user.uid).get();
    const timeout = new Promise(resolve => setTimeout(() => resolve(null), 5000));
    const userDoc = await Promise.race([roleLookup, timeout]);
    role = userDoc?.exists ? (userDoc.data().role || "buyer") : "buyer";
  } catch (error) {
    role = "buyer";
  }
  if (role !== "admin") {
    await auth.signOut();
    login.hidden = false;
    shell.hidden = true;
    error.textContent = "This account does not have administrator access.";
    return;
  }
  login.hidden = true;
  shell.hidden = false;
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

async function loadDashboard() {
  let ordersSnap, usersSnap, productsSnap;
  try {
    [ordersSnap, usersSnap, productsSnap] = await Promise.all([
      db.collection("orders").get(),
      db.collection("users").get(),
      db.collection("products").get()
    ]);
  } catch (loadError) {
    error.textContent = "Dashboard data could not be loaded. Check Firestore rules and deployment.";
    return;
  }

  const orders = ordersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  const customers = usersSnap.docs.filter(doc => doc.data().role !== "admin");
  const revenue = orders.filter(order => order.paymentStatus === "paid").reduce((sum, order) => sum + Number(order.amountGhs || order.total || 0), 0);

  document.querySelector("#metricRevenue").textContent = `GH₵${revenue.toLocaleString("en-GH")}`;
  document.querySelector("#metricOrders").textContent = orders.length;
  document.querySelector("#metricCustomers").textContent = customers.length;
  document.querySelector("#metricProducts").textContent = productsSnap.size;

  document.querySelector("#recentOrders").innerHTML = orders.sort((a,b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)).slice(0,8).map(order => `
    <tr><td>${order.reference || order.id}</td><td>${order.status || "pending_payment"}</td><td>GH₵${Number(order.amountGhs || order.total || 0).toLocaleString("en-GH")}</td><td>${order.createdAt?.toDate ? order.createdAt.toDate().toLocaleDateString() : "—"}</td></tr>`).join("") || '<tr><td colspan="4">No orders yet</td></tr>';

  renderAllOrders(orders);
  renderCustomers(usersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
  renderProducts(productsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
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
      await db.collection("orders").doc(select.dataset.orderStatus).update({ status: select.value, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    });
  });
}

function renderCustomers(customers) {
  document.querySelector("#adminCustomers").innerHTML = customers.map(customer => `
    <article class="admin-list-item"><div></div><div><h3>${customer.email || "Customer"}</h3><p>${customer.role || "customer"} · ${customer.id}</p></div><span>${customer.createdAt?.toDate ? customer.createdAt.toDate().toLocaleDateString() : ""}</span></article>`).join("") || '<p>No customers yet</p>';
}

function renderProducts(products) {
  document.querySelector("#adminProducts").innerHTML = products.map(product => `
    <article class="admin-list-item"><img src="${product.image || ""}" alt=""><div><h3>${product.name}</h3><p>GH₵${product.price} · Stock ${product.quantity ?? 0}</p></div><button type="button" data-delete-product="${product.id}">Delete</button></article>`).join("") || '<p>No products yet</p>';

  document.querySelectorAll("[data-delete-product]").forEach(button => {
    button.addEventListener("click", async () => {
      if (confirm("Delete this product?")) {
        await db.collection("products").doc(button.dataset.deleteProduct).delete();
        loadDashboard();
      }
    });
  });
}

document.querySelector("#productForm").addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target).entries());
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
  loadDashboard();
});
