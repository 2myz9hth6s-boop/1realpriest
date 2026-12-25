const products = window.priestProducts;
const supabaseClient = window.priestSupabase;
const money = value => `GH₵${value.toLocaleString("en-GH")}`;
const readStore = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
let cart = readStore("priest-cart", []);
let wishlist = readStore("priest-wishlist", []);
let activeCategory = "all";
let activeProductImages = [];
let activeProductImageIndex = 0;

const $ = selector => document.querySelector(selector);
const grid = $("#productGrid");
const toast = $("#toast");
const sameId = (left, right) => String(left) === String(right);
const findProduct = id => products.find(product => sameId(product.id, id));
const availableProductIds = new Set(products.map(product => String(product.id)));
cart = cart.filter(item => availableProductIds.has(String(item.id)));
wishlist = wishlist.filter(id => availableProductIds.has(String(id)));

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 3200);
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
        <button type="button" class="wishlist-toggle ${wishlist.some(id => sameId(id, product.id)) ? "active" : ""}" data-wishlist="${product.id}" aria-label="Add ${product.name} to wishlist">${wishlist.some(id => sameId(id, product.id)) ? "♥" : "♡"}</button>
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
  const product = findProduct(productId);
  if (!product) {
    showToast("This product is no longer available");
    return;
  }
  const existing = cart.find(item => sameId(item.id, product.id) && item.size === size);
  if (existing) existing.quantity += 1;
  else cart.push({ id: product.id, size, quantity: 1 });
  saveStores();
  renderCart();
  showToast("Added to bag");
}

function cartTotal() {
  return cart.reduce((total, item) => {
    const product = findProduct(item.id);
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
    const product = findProduct(item.id);
    if (!product) return "";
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
    const product = findProduct(id);
    if (!product) return "";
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
  const product = findProduct(productId);
  if (!product) return;
  activeProductImages = product.images || [{ src: product.image, alt: product.name }];
  activeProductImageIndex = 0;
  $("#productDetail").innerHTML = `<div class="product-detail">
    <div class="product-gallery">
      <div class="product-gallery-stage" data-gallery-stage aria-label="Product photos">
        <div class="product-gallery-track" data-gallery-track>
          ${activeProductImages.map((image, index) => `<div class="product-gallery-slide" data-gallery-slide><img src="${image.src}" alt="${image.alt}" ${index ? 'loading="lazy"' : ""}></div>`).join("")}
        </div>
        ${activeProductImages.length > 1 ? `<button class="gallery-arrow gallery-previous" type="button" data-gallery-step="-1" aria-label="Previous product photo">‹</button><button class="gallery-arrow gallery-next" type="button" data-gallery-step="1" aria-label="Next product photo">›</button><span class="gallery-count" data-gallery-count aria-live="polite">1 / ${activeProductImages.length}</span>` : ""}
      </div>
      ${activeProductImages.length > 1 ? `<div class="product-gallery-thumbnails" aria-label="Choose a product photo">${activeProductImages.map((image, index) => `<button type="button" class="gallery-thumbnail${index === 0 ? " active" : ""}" data-gallery-image-index="${index}" aria-label="${image.alt}" aria-current="${index === 0 ? "true" : "false"}"><img src="${image.src}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
    </div>
    <div class="product-detail-copy">
      <p class="eyebrow">${product.label}</p><h2>${product.name}</h2><p class="detail-price">${money(product.price)}</p>
      <p>${product.category === "sets" ? "A coordinated PRIEST set built for a strong everyday silhouette." : "Premium heavyweight streetwear cut in a relaxed, confident silhouette."}</p>
      <span class="option-label">Select size</span><div class="size-options"><button type="button" class="size-option" data-size-choice="S">S</button><button type="button" class="size-option active" data-size-choice="M">M</button><button type="button" class="size-option" data-size-choice="L">L</button><button type="button" class="size-option" data-size-choice="XL">XL</button></div>
      <div class="detail-actions"><button type="button" class="primary-button" data-detail-add="${product.id}">Add to bag <span>→</span></button><button type="button" class="wishlist-toggle ${wishlist.some(id => sameId(id, product.id)) ? "active" : ""}" data-wishlist="${product.id}" aria-label="Add to wishlist">${wishlist.some(id => sameId(id, product.id)) ? "♥" : "♡"}</button></div>
    </div>
  </div>`;
  $("#productDialog").showModal();
}

function showProductImage(index) {
  const track = $("[data-gallery-track]");
  if (!track || !activeProductImages.length) return;
  activeProductImageIndex = (index + activeProductImages.length) % activeProductImages.length;
  track.scrollTo({ left: activeProductImageIndex * track.clientWidth, behavior: "smooth" });
  updateProductGallery();
}

function updateProductGallery() {
  const count = $("[data-gallery-count]");
  if (count) count.textContent = `${activeProductImageIndex + 1} / ${activeProductImages.length}`;
  document.querySelectorAll("[data-gallery-image-index]").forEach((button, index) => {
    const active = index === activeProductImageIndex;
    button.classList.toggle("active", active);
    button.setAttribute("aria-current", String(active));
  });
}

function openCheckout() {
  closeDrawers();
  if (!cart.length) return showToast("Your bag is empty");
  $("#checkoutItems").innerHTML = cart.map(item => {
    const product = findProduct(item.id);
    if (!product) return "";
    return `<div class="summary-row"><img src="${product.image}" alt="${product.name}"><p>${product.name}<br>Size ${item.size} × ${item.quantity}</p><strong>${money(product.price * item.quantity)}</strong></div>`;
  }).join("");
  $("#checkoutTotal").textContent = money(cartTotal());
  $("#checkoutDialog").showModal();
}

async function handleCheckout(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const checkoutMessage = $("#checkoutMessage");
  checkoutMessage.textContent = "";
  if (!form.reportValidity()) return;
  if (!cart.length) {
    checkoutMessage.textContent = "Your bag is empty.";
    return;
  }
  if (window.location.protocol === "file:") {
    checkoutMessage.textContent = "Open the shop on localhost or its hosted website to continue to Paystack.";
    return;
  }

  if (!supabaseClient) {
    checkoutMessage.textContent = "Online checkout is not configured yet. Please contact the shop.";
    return;
  }

  const submitButton = form.querySelector("[type='submit']");
  submitButton.disabled = true;
  submitButton.textContent = "PREPARING YOUR ORDER…";
  checkoutMessage.textContent = "Checking your account…";
  try {
    const { data: { session }, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) {
      location.assign("account.html?return=checkout");
      return;
    }

    const formData = new FormData(form);
    const delivery = Object.fromEntries(formData.entries());
    checkoutMessage.textContent = "Preparing your secure payment…";
    const { data, error } = await supabaseClient.functions.invoke("initialize-payment", {
      body: {
        cart: cart.map(item => ({ id: item.id, size: item.size, quantity: item.quantity })),
        delivery,
      },
    });
    if (error) {
      let detail = error.message;
      try {
        const response = await error.context?.json();
        if (response?.error) detail = response.error;
      } catch (responseError) {
        console.error("Could not read payment error response:", responseError);
      }
      throw new Error(detail || "Could not prepare your order.");
    }
    const paymentUrl = new URL(data?.authorizationUrl || "");
    if (paymentUrl.protocol !== "https:" ||
        !(paymentUrl.hostname === "paystack.com" || paymentUrl.hostname.endsWith(".paystack.com"))) {
      throw new Error("The payment service returned an invalid checkout link.");
    }
    location.assign(paymentUrl.toString());
  } catch (error) {
    console.error("Checkout could not be initialized:", error);
    checkoutMessage.textContent = error.message || "Could not prepare your order. Please try again.";
    submitButton.disabled = false;
    submitButton.innerHTML = 'CONTINUE TO PAYMENT <span>→</span>';
  }
}

function toggleWishlist(id) {
  const product = findProduct(id);
  if (!product) return;
  id = product.id;
  if (wishlist.some(entry => sameId(entry, id))) wishlist = wishlist.filter(entry => !sameId(entry, id));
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
  if (action === "close-product") $("#productDialog").close();
  if (action === "close-checkout") $("#checkoutDialog").close();

  const galleryStep = event.target.closest("[data-gallery-step]")?.dataset.galleryStep;
  if (galleryStep) showProductImage(activeProductImageIndex + Number(galleryStep));

  const galleryImage = event.target.closest("[data-gallery-image-index]");
  if (galleryImage) showProductImage(Number(galleryImage.dataset.galleryImageIndex));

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
  if (addId) addToCart(addId);

  const detailAdd = event.target.closest("[data-detail-add]")?.dataset.detailAdd;
  if (detailAdd) {
    const size = $(".size-option.active")?.dataset.sizeChoice || "M";
    addToCart(detailAdd, size);
    $("#productDialog").close();
  }

  const wishlistId = event.target.closest("[data-wishlist]")?.dataset.wishlist;
  if (wishlistId) toggleWishlist(wishlistId);

  const wishlistRemove = event.target.closest("[data-wishlist-remove]")?.dataset.wishlistRemove;
  if (wishlistRemove) toggleWishlist(wishlistRemove);

  const wishlistAdd = event.target.closest("[data-wishlist-add]")?.dataset.wishlistAdd;
  if (wishlistAdd) {
    addToCart(wishlistAdd);
    showToast("Moved to bag");
  }

  const removeId = event.target.closest("[data-remove]");
  if (removeId) {
    cart = cart.filter(item => !(sameId(item.id, removeId.dataset.remove) && item.size === removeId.dataset.size));
    saveStores(); renderCart();
  }

  const quantity = event.target.closest("[data-quantity]");
  if (quantity) {
    const item = cart.find(entry => sameId(entry.id, quantity.dataset.id) && entry.size === quantity.dataset.size);
    if (item) {
      item.quantity += quantity.dataset.quantity === "up" ? 1 : -1;
      if (item.quantity < 1) cart = cart.filter(entry => entry !== item);
      saveStores(); renderCart();
    }
  }

  if (event.target.closest("[data-action='view-product']") || event.target.closest(".product-media")) {
    const card = event.target.closest(".product-card");
    if (card && !event.target.closest("button")) openProduct(card.dataset.id);
  }

  const sizeChoice = event.target.closest("[data-size-choice]");
  if (sizeChoice) {
    document.querySelectorAll(".size-option").forEach(option => option.classList.remove("active"));
    sizeChoice.classList.add("active");
  }
});

$("#productDetail").addEventListener("scroll", event => {
  const track = event.target.closest("[data-gallery-track]");
  if (!track || !track.clientWidth) return;
  const nextIndex = Math.round(track.scrollLeft / track.clientWidth);
  if (nextIndex !== activeProductImageIndex) {
    activeProductImageIndex = nextIndex;
    updateProductGallery();
  }
}, true);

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
    openProduct(result.dataset.searchId);
  }
});

$("#newsletterForm").addEventListener("submit", event => {
  event.preventDefault();
  showToast("Newsletter sign-up is temporarily unavailable");
});

$("#checkoutForm").addEventListener("submit", handleCheckout);

renderProducts();
renderCart();
renderWishlist();
updateCounts();

if (supabaseClient) {
  let navigationRequest = 0;
  const guestNavigation = document.querySelector(".mobile-bottom-nav:not([data-layout])");
  const buyerNavigation = document.querySelector('[data-layout="buyer"]');
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    const requestId = ++navigationRequest;
    const user = session?.user;
    const isSignedIn = Boolean(user);
    buyerNavigation.hidden = !isSignedIn;
    guestNavigation.hidden = isSignedIn;
    if (!user) return;

    window.setTimeout(async () => {
      if (requestId !== navigationRequest) return;
      try {
        const { data, error } = await supabaseClient
          .from("store_admins")
          .select("user_id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (requestId !== navigationRequest) return;
        if (error) throw error;
        const isBuyer = !data;
        buyerNavigation.hidden = !isBuyer;
        guestNavigation.hidden = isBuyer;
      } catch (error) {
        console.error("Could not determine account navigation:", error);
      }
    }, 0);
  });
}

if (new URLSearchParams(location.search).get("show") === "wishlist") {
  renderWishlist();
  openDrawer("#wishlistDrawer");
}

if (new URLSearchParams(location.search).get("checkout") === "1") {
  setTimeout(() => {
    if (cart.length) openCheckout();
  }, 250);
}