let products = [
  { id: 1, name: "Power Territory Tee", price: 180, category: "tees", image: "imgg/Prices 180/WhatsApp Image 2026-12-22 at 9.34.04 PM.jpeg", label: "Drop 001", featured: 10 },
  { id: 2, name: "Priest 81 Tee", price: 150, category: "tees", image: "imgg/prices 150/WhatsApp Image 2026-12-22 at 9.33.24 PM.jpeg", label: "New", featured: 9 },
  { id: 3, name: "Athletic Priest Set", price: 180, category: "sets", image: "imgg/Prices 180/WhatsApp Image 2026-12-22 at 9.34.02 PM.jpeg", label: "Best seller", featured: 8 },
  { id: 4, name: "Territory Graphic Tee", price: 150, category: "tees", image: "imgg/prices 150/WhatsApp Image 2026-12-22 at 9.33.23 PM.jpeg", label: "New", featured: 7 },
  { id: 5, name: "Black Gold Tee", price: 180, category: "tees", image: "imgg/Prices 180/WhatsApp Image 2026-12-22 at 9.30.57 PM.jpeg", label: "Limited", featured: 6 },
  { id: 6, name: "Priest Street Tee", price: 150, category: "tees", image: "imgg/prices 150/WhatsApp Image 2026-12-22 at 9.33.23 PM (1).jpeg", label: "New", featured: 5 },
  { id: 7, name: "Priest Territory Set", price: 180, category: "sets", image: "imgg/Prices 180/WhatsApp Image 2026-12-22 at 9.30.57 PM (1).jpeg", label: "Limited", featured: 4 },
  { id: 8, name: "Core Priest Tee", price: 150, category: "tees", image: "imgg/prices 150/WhatsApp Image 2026-12-22 at 9.33.22 PM.jpeg", label: "Essential", featured: 3 },
  { id: 9, name: "Signature Priest Set", price: 180, category: "sets", image: "imgg/Prices 180/WhatsApp Image 2026-12-22 at 9.30.56 PM.jpeg", label: "Drop 001", featured: 2 },
  { id: 10, name: "Priest Classic Tee", price: 150, category: "tees", image: "imgg/prices 150/WhatsApp Image 2026-12-22 at 9.33.22 PM (1).jpeg", label: "Essential", featured: 1 }
];

const money = value => `GH₵${value.toLocaleString("en-GH")}`;
const readStore = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
let cart = readStore("priest-cart", []);
let wishlist = readStore("priest-wishlist", []);
let activeCategory = "all";
let accountMode = "signin";

const firebaseReady = Boolean(window.priestFirebase);

async function getUserRole(uid) {
  if (!firebaseReady) return "buyer";
  try {
    const roleLookup = window.priestFirebase.db.collection("users").doc(uid).get();
    const timeout = new Promise(resolve => setTimeout(() => resolve(null), 5000));
    const userDoc = await Promise.race([roleLookup, timeout]);
    return userDoc?.exists ? (userDoc.data().role || "buyer") : "buyer";
  } catch (error) {
    console.warn("Could not read user role:", error.message);
    return "buyer";
  }
}

const $ = selector => document.querySelector(selector);
const grid = $("#productGrid");
const toast = $("#toast");

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2400);
}

function firebaseAuthError(error) {
  const messages = {
    "auth/invalid-email": "Enter a valid email address.",
    "auth/user-not-found": "No account exists for this email.",
    "auth/wrong-password": "The email or password is incorrect.",
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/invalid-login-credentials": "The email or password is incorrect.",
    "auth/email-already-in-use": "This email is already registered. Use Sign in instead.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/user-disabled": "This account has been disabled.",
    "auth/operation-not-allowed": "Email and password sign-in is not enabled in Firebase.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes before trying again.",
    "auth/network-request-failed": "Network error. Check your internet connection."
  };
  return messages[error.code] || error.message || "Unable to sign in.";
}

function saveStores() {
  localStorage.setItem("priest-cart", JSON.stringify(cart));
  localStorage.setItem("priest-wishlist", JSON.stringify(wishlist));
  updateCounts();
}

function updateCounts() {
  $("#cartCount").textContent = cart.reduce((sum, item) => sum + item.quantity, 0);
  $("#wishlistCount").textContent = wishlist.length;
}

function renderProducts() {
  const sort = $("#sortSelect")?.value || "featured";
  let shown = products.filter(product => activeCategory === "all" || product.category === activeCategory);
  if (sort === "price-low") shown.sort((a, b) => a.price - b.price);
  if (sort === "price-high") shown.sort((a, b) => b.price - a.price);
  if (sort === "newest") shown.sort((a, b) => b.featured - a.featured);

  grid.innerHTML = shown.map((product, index) => `
    <article class="product-card" data-id="${product.id}" style="--reveal-delay:${Math.min(index * 70, 420)}ms">
      <div class="product-media">
        <img src="${product.image}" alt="${product.name}" loading="lazy" data-action="view-product">
        <button type="button" class="wishlist-toggle ${wishlist.includes(product.id) ? "active" : ""}" data-wishlist="${product.id}" aria-label="Add ${product.name} to wishlist">${wishlist.includes(product.id) ? "♥" : "♡"}</button>
        <button type="button" class="quick-add" data-add="${product.id}">Quick add</button>
      </div>
      <div class="product-info">
        <h3>${product.name}</h3>
        <p>${product.label}</p>
        <strong>${money(product.price)}</strong>
      </div>
    </article>
  `).join("");
}

function addToCart(productId, size = "M") {
  const existing = cart.find(item => item.id === productId && item.size === size);
  if (existing) existing.quantity += 1;
  else cart.push({ id: productId, size, quantity: 1 });
  saveStores();
  renderCart();
  showToast("Added to bag");
}

function cartTotal() {
  return cart.reduce((total, item) => {
    const product = products.find(entry => entry.id === item.id);
    return total + (product?.price || 0) * item.quantity;
  }, 0);
}

function renderCart() {
  const body = $("#cartItems");
  const footer = $("#cartFooter");
  if (!cart.length) {
    body.innerHTML = `<div class="empty-state"><div><p>Your bag is empty.</p><button type="button" class="text-link" data-action="close-drawer">Continue shopping</button></div></div>`;
    footer.innerHTML = "";
    return;
  }
  body.innerHTML = cart.map(item => {
    const product = products.find(entry => entry.id === item.id);
    return `<div class="cart-row">
      <img src="${product.image}" alt="${product.name}">
      <div><h3>${product.name}</h3><p>Size ${item.size}</p>
        <div class="quantity"><button type="button" data-quantity="down" data-id="${item.id}" data-size="${item.size}" aria-label="Decrease quantity">−</button><span>${item.quantity}</span><button type="button" data-quantity="up" data-id="${item.id}" data-size="${item.size}" aria-label="Increase quantity">+</button></div>
      </div>
      <button type="button" class="remove-item" data-remove="${item.id}" data-size="${item.size}" aria-label="Remove item">×</button>
    </div>`;
  }).join("");
  footer.innerHTML = `<div class="cart-total"><span>Subtotal</span><strong>${money(cartTotal())}</strong></div><button type="button" class="primary-button" data-action="checkout">Checkout <span>→</span></button>`;
}

function renderWishlist() {
  const body = $("#wishlistItems");
  if (!wishlist.length) {
    body.innerHTML = `<div class="empty-state"><div><p>Your wishlist is empty.</p></div></div>`;
    return;
  }
  body.innerHTML = wishlist.map(id => {
    const product = products.find(entry => entry.id === id);
    return `<div class="wishlist-row"><img src="${product.image}" alt="${product.name}"><div><h3>${product.name}</h3><p>${money(product.price)}</p><button type="button" class="wishlist-add" data-wishlist-add="${id}">ADD TO BAG</button></div><button type="button" class="remove-item" data-wishlist-remove="${id}" aria-label="Remove from wishlist">×</button></div>`;
  }).join("");
}

function openDrawer(id) {
  $("#overlay").hidden = false;
  document.body.classList.add("drawer-open");
  $(id).classList.add("open");
  $(id).setAttribute("aria-hidden", "false");
}

function closeDrawers() {
  document.querySelectorAll(".drawer").forEach(drawer => drawer.classList.remove("open"));
  document.querySelectorAll(".drawer").forEach(drawer => drawer.setAttribute("aria-hidden", "true"));
  $("#overlay").hidden = true;
  document.body.classList.remove("drawer-open");
}

function openProduct(productId) {
  const product = products.find(entry => entry.id === productId);
  $("#productDetail").innerHTML = `<div class="product-detail">
    <div class="product-detail-image"><img src="${product.image}" alt="${product.name}"></div>
    <div class="product-detail-copy">
      <p class="eyebrow">${product.label}</p><h2>${product.name}</h2><p class="detail-price">${money(product.price)}</p>
      <p>${product.category === "sets" ? "A coordinated PRIEST set built for a strong everyday silhouette." : "Premium heavyweight streetwear cut in a relaxed, confident silhouette."}</p>
      <span class="option-label">Select size</span><div class="size-options"><button type="button" class="size-option" data-size-choice="S">S</button><button type="button" class="size-option active" data-size-choice="M">M</button><button type="button" class="size-option" data-size-choice="L">L</button><button type="button" class="size-option" data-size-choice="XL">XL</button></div>
      <div class="detail-actions"><button type="button" class="primary-button" data-detail-add="${product.id}">Add to bag <span>→</span></button><button type="button" class="wishlist-toggle ${wishlist.includes(product.id) ? "active" : ""}" data-wishlist="${product.id}" aria-label="Add to wishlist">${wishlist.includes(product.id) ? "♥" : "♡"}</button></div>
    </div>
  </div>`;
  $("#productDialog").showModal();
}

function openCheckout() {
  closeDrawers();
  if (!cart.length) return showToast("Your bag is empty");
  $("#checkoutItems").innerHTML = cart.map(item => {
    const product = products.find(entry => entry.id === item.id);
    return `<div class="summary-row"><img src="${product.image}" alt="${product.name}"><p>${product.name}<br>Size ${item.size} × ${item.quantity}</p><strong>${money(product.price * item.quantity)}</strong></div>`;
  }).join("");
  $("#checkoutTotal").textContent = money(cartTotal());
  $("#checkoutDialog").showModal();
}

function toggleWishlist(id) {
  id = Number(id);
  if (wishlist.includes(id)) wishlist = wishlist.filter(entry => entry !== id);
  else wishlist.push(id);
  saveStores();
  renderProducts();
  renderWishlist();
  showToast(wishlist.includes(id) ? "Saved to wishlist" : "Removed from wishlist");
}

document.addEventListener("click", event => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "close-announcement") event.target.closest(".announcement").remove();
  if (action === "menu") { $("#mobileNav").classList.add("open"); $("#mobileNav").setAttribute("aria-hidden", "false"); }
  if (action === "close-menu") { $("#mobileNav").classList.remove("open"); $("#mobileNav").setAttribute("aria-hidden", "true"); }
  if (action === "cart") { renderCart(); openDrawer("#cartDrawer"); }
  if (action === "wishlist") { renderWishlist(); openDrawer("#wishlistDrawer"); }
  if (action === "close-drawer") closeDrawers();
  if (action === "checkout") openCheckout();
  if (action === "search") $("#searchDialog").showModal();
  if (action === "account") {
    accountMode = "signin";
    $("#mobileNav").classList.remove("open");
    $("#mobileNav").setAttribute("aria-hidden", "true");
    $("#accountDialog").querySelector("h2").textContent = "Member access";
    $("#accountDialog").querySelector("button[type='submit']").firstChild.textContent = "Sign in ";
    $("#accountDialog").showModal();
  }
  if (action === "register" || action === "register-mode") {
    accountMode = "register";
    $("#accountDialog").querySelector("h2").textContent = "Create account";
    $("#accountDialog").querySelector("button[type='submit']").firstChild.textContent = "Create account ";
    document.querySelectorAll(".account-tabs button").forEach(tab => tab.classList.toggle("active", tab.dataset.action === "register-mode"));
    $("#accountDialog").showModal();
  }
  if (action === "signin-mode") {
    accountMode = "signin";
    $("#accountDialog").querySelector("h2").textContent = "Member access";
    $("#accountDialog").querySelector("button[type='submit']").firstChild.textContent = "Sign in ";
    document.querySelectorAll(".account-tabs button").forEach(tab => tab.classList.toggle("active", tab.dataset.action === "signin-mode"));
  }
  if (action === "reset-password") {
    const email = $("#accountDialog").querySelector("input[type='email']")?.value.trim();
    if (!email) {
      showToast("Enter your email first");
      $("#accountDialog").querySelector("input[type='email']")?.focus();
      return;
    }
    if (!firebaseReady) {
      showToast("Firebase is not available");
      return;
    }
    const resetButton = $("#accountDialog").querySelector('[data-action="reset-password"]');
    resetButton.disabled = true;
    window.priestFirebase.auth.sendPasswordResetEmail(email)
      .then(() => showToast("Password reset email sent"))
      .catch(error => showToast(firebaseAuthError(error)))
      .finally(() => { resetButton.disabled = false; });
  }
  if (action === "close-product") $("#productDialog").close();
  if (action === "close-checkout") $("#checkoutDialog").close();
  if (action === "close-account") $("#accountDialog").close();

  const filterLink = event.target.closest("[data-filter-link]")?.dataset.filterLink;
  if (filterLink) {
    activeCategory = filterLink;
    document.querySelectorAll(".filter-chip").forEach(chip => chip.classList.toggle("active", chip.dataset.category === activeCategory));
    $("#mobileNav")?.classList.remove("open");
    renderProducts();
  }

  const category = event.target.closest("[data-category]")?.dataset.category;
  if (category) {
    activeCategory = category;
    document.querySelectorAll(".filter-chip").forEach(chip => chip.classList.toggle("active", chip.dataset.category === category));
    renderProducts();
  }

  const addId = event.target.closest("[data-add]")?.dataset.add;
  if (addId) addToCart(Number(addId));

  const detailAdd = event.target.closest("[data-detail-add]")?.dataset.detailAdd;
  if (detailAdd) {
    const size = $(".size-option.active")?.dataset.sizeChoice || "M";
    addToCart(Number(detailAdd), size);
    $("#productDialog").close();
  }

  const wishlistId = event.target.closest("[data-wishlist]")?.dataset.wishlist;
  if (wishlistId) toggleWishlist(wishlistId);

  const wishlistRemove = event.target.closest("[data-wishlist-remove]")?.dataset.wishlistRemove;
  if (wishlistRemove) toggleWishlist(wishlistRemove);

  const wishlistAdd = event.target.closest("[data-wishlist-add]")?.dataset.wishlistAdd;
  if (wishlistAdd) {
    addToCart(Number(wishlistAdd));
    showToast("Moved to bag");
  }

  const removeId = event.target.closest("[data-remove]");
  if (removeId) {
    cart = cart.filter(item => !(item.id === Number(removeId.dataset.remove) && item.size === removeId.dataset.size));
    saveStores(); renderCart();
  }

  const quantity = event.target.closest("[data-quantity]");
  if (quantity) {
    const item = cart.find(entry => entry.id === Number(quantity.dataset.id) && entry.size === quantity.dataset.size);
    if (item) {
      item.quantity += quantity.dataset.quantity === "up" ? 1 : -1;
      if (item.quantity < 1) cart = cart.filter(entry => entry !== item);
      saveStores(); renderCart();
    }
  }

  if (event.target.closest("[data-action='view-product']") || event.target.closest(".product-media")) {
    const card = event.target.closest(".product-card");
    if (card && !event.target.closest("button")) openProduct(Number(card.dataset.id));
  }

  const sizeChoice = event.target.closest("[data-size-choice]");
  if (sizeChoice) {
    document.querySelectorAll(".size-option").forEach(option => option.classList.remove("active"));
    sizeChoice.classList.add("active");
  }
});

$("#overlay").addEventListener("click", closeDrawers);
$("#sortSelect").addEventListener("change", renderProducts);

$("#searchInput").addEventListener("input", event => {
  const term = event.target.value.trim().toLowerCase();
  const matches = term ? products.filter(product => `${product.name} ${product.category}`.toLowerCase().includes(term)) : [];
  $("#searchResults").innerHTML = matches.length ? matches.map(product => `<button type="button" class="search-result" data-search-id="${product.id}"><img src="${product.image}" alt="${product.name}"><div><h3>${product.name}</h3><p>${product.category}</p></div><strong>${money(product.price)}</strong></button>`).join("") : `<p style="padding:20px 0;color:#706e66">${term ? "No pieces found." : "Start typing to search."}</p>`;
});

$("#searchResults").addEventListener("click", event => {
  const result = event.target.closest("[data-search-id]");
  if (result) {
    $("#searchDialog").close();
    openProduct(Number(result.dataset.searchId));
  }
});

$("#newsletterForm").addEventListener("submit", async event => {
  event.preventDefault();
  const email = $("#newsletterEmail").value.trim();
  if (firebaseReady) {
    try {
      await window.priestFirebase.db.collection("newsletter").add({
        email,
        subscribedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      showToast("You're on the PRIEST list");
    } catch (error) {
      showToast(error.message);
    }
  } else {
    showToast("You're on the PRIEST list");
  }
  event.target.reset();
});

$("#accountForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!firebaseReady) {
    showToast("Firebase is not available");
    return;
  }
  const inputs = event.target.querySelectorAll("input");
  const email = inputs[0].value.trim();
  const password = inputs[1].value;
  const submitButton = event.target.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    if (accountMode === "register") {
      const credential = await window.priestFirebase.auth.createUserWithEmailAndPassword(email, password);
      $("#accountDialog").close();
      showToast("Account created successfully");
      event.target.reset();
      accountMode = "signin";
      window.priestFirebase.db.collection("users").doc(credential.user.uid).set({
        email,
        role: "buyer",
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true }).catch(error => console.warn("Could not create user record:", error.message));
      return;
    }

    const credential = await window.priestFirebase.auth.signInWithEmailAndPassword(email, password);
    $("#accountDialog").close();
    showToast("Signed in successfully");
    getUserRole(credential.user.uid).then(role => {
      if (role === "admin") {
        window.location.assign("admin.html");
      }
    });
    window.priestFirebase.db.collection("users").doc(credential.user.uid).set({
      email,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).catch(error => console.warn("Could not update user record:", error.message));
    return;
  } catch (error) {
    showToast(firebaseAuthError(error));
  } finally {
    submitButton.disabled = false;
  }
});

$("#checkoutForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!event.target.reportValidity()) return;
  if (!firebaseReady) {
    showToast("Firebase is not available");
    return;
  }

  const submitButton = event.target.querySelector("button[type='submit']");
  const originalText = submitButton.innerHTML;
  submitButton.disabled = true;
  submitButton.textContent = "Preparing payment...";

  try {
    const delivery = Object.fromEntries(new FormData(event.target).entries());
    const initializePayment = window.priestFirebase.functions.httpsCallable("initializePayment");
    const result = await initializePayment({
      items: cart,
      delivery,
      callbackUrl: `${window.location.origin}${window.location.pathname}?payment=callback`
    });

    const { authorizationUrl, reference, orderId } = result.data;
    localStorage.setItem("priest-payment", JSON.stringify({ reference, orderId }));
    window.location.assign(authorizationUrl);
  } catch (error) {
    submitButton.disabled = false;
    submitButton.innerHTML = originalText;
    showToast(error.message || "Unable to initialize payment");
  }
});

async function loadFirebaseProducts() {
  if (!firebaseReady) return;
  try {
    const snapshot = await window.priestFirebase.db.collection("products").orderBy("featured", "desc").get();
    if (!snapshot.empty) {
      products = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      renderProducts();
    }
  } catch (error) {
    console.warn("Could not load Firestore products:", error.message);
  }
}

async function verifyReturnedPayment() {
  const params = new URLSearchParams(window.location.search);
  const reference = params.get("reference") || readStore("priest-payment", null)?.reference;
  if (!reference || params.get("payment") !== "callback" && !params.has("reference")) return;

  try {
    const verifyPayment = window.priestFirebase.functions.httpsCallable("verifyPayment");
    await verifyPayment({ reference });
    localStorage.removeItem("priest-payment");
    showToast("Payment confirmed");
  } catch (error) {
    showToast(error.message || "Payment could not be confirmed");
  }
}

if (firebaseReady) {
  verifyReturnedPayment();
  window.priestFirebase.auth.onAuthStateChanged(async user => {
    document.querySelectorAll('[data-action="account"]').forEach(button => {
      button.setAttribute("aria-label", user ? "My account" : "Account");
    });

    const signedInActions = $("#signedInActions");
    const accountForm = $("#accountForm");
    const accountSwitch = $(".account-switch");

    if (user) {
      const userRef = window.priestFirebase.db.collection("users").doc(user.uid);
      userRef.get().then(async userDoc => {
        if (!userDoc.exists) {
          await userRef.set({
            email: user.email,
            role: "buyer",
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          }, { merge: true });
        } else {
          await userRef.set({
            email: user.email,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          }, { merge: true });
        }
      }).catch(error => console.warn("Could not update user record:", error.message));

      const token = await user.getIdTokenResult().catch(() => ({ claims: {} }));
      if (signedInActions) signedInActions.hidden = false;
      if (accountForm) accountForm.hidden = true;
      if (accountSwitch) accountSwitch.hidden = true;
      getUserRole(user.uid).then(role => {
        if (role === "admin") {
          window.location.href = "admin.html";
        }
      });
    } else {
      if (signedInActions) signedInActions.hidden = true;
      if (accountForm) accountForm.hidden = false;
      if (accountSwitch) accountSwitch.hidden = false;
    }
  });

  $("#signOutButton")?.addEventListener("click", async () => {
    await window.priestFirebase.auth.signOut();
    $("#accountDialog").close();
    showToast("Signed out");
  });
}

renderProducts();
loadFirebaseProducts();
renderCart();
renderWishlist();
updateCounts();
