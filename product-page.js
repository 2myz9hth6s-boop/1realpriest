(() => {
  const products = window.priestProducts;
  const params = new URLSearchParams(location.search);
  const product = products.find(item => String(item.id) === params.get("id"));
  const content = document.querySelector("#productPageContent");
  const cartCount = document.querySelector("#productCartCount");
  const mobileCartCount = document.querySelector("#productMobileCartCount");
  const toast = document.querySelector("#productToast");
  const readStore = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  let cart = readStore("priest-cart", []);
  const allowedIds = new Set(products.map(item => String(item.id)));
  cart = cart.filter(item => allowedIds.has(String(item.id)));
  let wishlist = readStore("priest-wishlist", []).filter(id => allowedIds.has(String(id)));
  let selectedSize = "M";
  let currentImage = 0;
  let toastTimer;

  const money = value => `GH₵${Number(value).toLocaleString("en-GH")}`;
  const isWishlisted = () => wishlist.some(id => String(id) === String(product.id));

  function updateCartCount() {
    const total = cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    cartCount.textContent = total;
    mobileCartCount.textContent = total;
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function saveStores() {
    localStorage.setItem("priest-cart", JSON.stringify(cart));
    localStorage.setItem("priest-wishlist", JSON.stringify(wishlist));
    updateCartCount();
  }

  function updateGallery() {
    const track = content.querySelector("[data-product-gallery-track]");
    if (track) track.scrollTo({ left: currentImage * track.clientWidth, behavior: "smooth" });
    const count = content.querySelector("[data-product-gallery-count]");
    if (count) count.textContent = `${currentImage + 1} / ${product.images.length}`;
    content.querySelectorAll("[data-product-image]").forEach((button, index) => {
      const active = index === currentImage;
      button.classList.toggle("active", active);
      button.setAttribute("aria-current", String(active));
    });
  }

  function selectImage(index) {
    currentImage = (index + product.images.length) % product.images.length;
    updateGallery();
  }

  function render() {
    document.title = `${product.name} — PRIEST`;
    document.querySelector('meta[name="description"]').content = `${product.name} from PRIEST. View product photos and shop the drop.`;
    document.querySelector("#productBreadcrumbName").textContent = product.name;
    const images = product.images?.length ? product.images : [{ src: product.image, alt: product.name }];
    content.innerHTML = `
      <section class="product-page-layout">
        <div class="product-page-gallery" aria-label="${product.name} photos">
          <div class="product-page-gallery-stage">
            <div class="product-page-gallery-track" data-product-gallery-track tabindex="0" aria-label="Swipe or use arrow keys to browse product photos">
              ${images.map((image, index) => `<div class="product-page-slide"><img src="${image.src}" alt="${image.alt}" ${index ? 'loading="lazy"' : ""}></div>`).join("")}
            </div>
            ${images.length > 1 ? `<button class="product-gallery-arrow previous" type="button" data-gallery-step="-1" aria-label="Previous photo">‹</button><button class="product-gallery-arrow next" type="button" data-gallery-step="1" aria-label="Next photo">›</button><span class="product-gallery-count" data-product-gallery-count aria-live="polite">1 / ${images.length}</span>` : ""}
          </div>
          ${images.length > 1 ? `<div class="product-page-thumbnails" aria-label="Choose a product photo">${images.map((image, index) => `<button type="button" class="product-page-thumbnail${index === 0 ? " active" : ""}" data-product-image="${index}" aria-label="${image.alt}" aria-current="${index === 0 ? "true" : "false"}"><img src="${image.src}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
        </div>
        <div class="product-page-info">
          <p class="eyebrow">${product.label}</p>
          <h1>${product.name}</h1>
          <p class="product-page-price">${money(product.price)}</p>
          <p class="product-page-description">Premium PRIEST streetwear, made for presence. A relaxed everyday fit, finished with the ${product.name === "Power Territory Tee" ? "Power Territory" : "PRIEST 81"} graphic.</p>
          <div class="product-page-option-title"><span>Choose your size</span><span>Relaxed fit</span></div>
          <div class="product-page-sizes" aria-label="Choose a size">
            ${["S", "M", "L", "XL"].map(size => `<button type="button" class="product-page-size${size === selectedSize ? " active" : ""}" data-size="${size}" aria-pressed="${size === selectedSize}">${size}</button>`).join("")}
          </div>
          <div class="product-page-actions">
            <button type="button" class="primary-button" data-add-to-bag>Add to bag <span>→</span></button>
            <button type="button" class="product-page-wishlist${isWishlisted() ? " active" : ""}" data-toggle-wishlist aria-label="${isWishlisted() ? "Remove from" : "Add to"} wishlist" aria-pressed="${isWishlisted()}">${isWishlisted() ? "♥" : "♡"}</button>
          </div>
          <button type="button" class="primary-button product-buy-now" data-buy-now>Buy now <span>→</span></button>
          <p class="product-page-delivery">Secure checkout with Paystack.<br>Delivery details and payment are confirmed at checkout.</p>
        </div>
      </section>
      ${products.length > 1 ? `<section class="product-page-related"><h2>You may also like</h2>${products.filter(item => item.id !== product.id).map(item => `<a class="product-page-related-link" href="product.html?id=${item.id}"><img src="${item.image}" alt="${item.name}" loading="lazy"><span>${item.name}</span><strong>${money(item.price)}</strong></a>`).join("")}</section>` : ""}
    `;
    updateCartCount();
  }

  if (!product) {
    document.title = "Product not found — PRIEST";
    content.innerHTML = '<section class="product-page-not-found"><h1>Product not found.</h1><p>That piece may no longer be available.</p><a class="primary-button" href="index.html#shop">Back to the shop <span>→</span></a></section>';
    updateCartCount();
    return;
  }

  render();

  content.addEventListener("click", event => {
    const step = event.target.closest("[data-gallery-step]");
    if (step) {
      selectImage(currentImage + Number(step.dataset.galleryStep));
      return;
    }
    const image = event.target.closest("[data-product-image]");
    if (image) {
      selectImage(Number(image.dataset.productImage));
      return;
    }
    const size = event.target.closest("[data-size]");
    if (size) {
      selectedSize = size.dataset.size;
      content.querySelectorAll("[data-size]").forEach(button => {
        const active = button.dataset.size === selectedSize;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      return;
    }
    if (event.target.closest("[data-toggle-wishlist]")) {
      wishlist = isWishlisted()
        ? wishlist.filter(id => String(id) !== String(product.id))
        : [...wishlist, product.id];
      saveStores();
      const button = content.querySelector("[data-toggle-wishlist]");
      const active = isWishlisted();
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", `${active ? "Remove from" : "Add to"} wishlist`);
      button.textContent = active ? "♥" : "♡";
      showToast(active ? "Saved to wishlist" : "Removed from wishlist");
      return;
    }
    if (event.target.closest("[data-add-to-bag]") || event.target.closest("[data-buy-now]")) {
      const existing = cart.find(item => String(item.id) === String(product.id) && item.size === selectedSize);
      if (existing) existing.quantity += 1;
      else cart.push({ id: product.id, size: selectedSize, quantity: 1 });
      saveStores();
      if (event.target.closest("[data-buy-now]")) {
        location.assign("index.html?checkout=1");
        return;
      }
      showToast(`${product.name} · size ${selectedSize} added to your bag`);
    }
  });

  content.querySelector("[data-product-gallery-track]")?.addEventListener("scroll", event => {
    const track = event.currentTarget;
    if (!track.clientWidth) return;
    const nextImage = Math.round(track.scrollLeft / track.clientWidth);
    if (nextImage !== currentImage) {
      currentImage = nextImage;
      const count = content.querySelector("[data-product-gallery-count]");
      if (count) count.textContent = `${currentImage + 1} / ${product.images.length}`;
      content.querySelectorAll("[data-product-image]").forEach((button, index) => {
        const active = index === currentImage;
        button.classList.toggle("active", active);
        button.setAttribute("aria-current", String(active));
      });
    }
  });
  content.querySelector("[data-product-gallery-track]")?.addEventListener("keydown", event => {
    if (event.key === "ArrowRight") selectImage(currentImage + 1);
    if (event.key === "ArrowLeft") selectImage(currentImage - 1);
  });
})();
