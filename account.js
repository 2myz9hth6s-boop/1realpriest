(() => {
  const $ = selector => document.querySelector(selector);
  const supabase = window.priestSupabase;
  const guestNavigation = $('[data-layout="guest"]');
  const buyerNavigation = $('[data-layout="buyer"]');
  let mode = "login";
  let currentUser = null;
  let currentOrdersRequest = 0;
  const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
  const money = value => `GH₵${Number(value || 0).toLocaleString("en-GH")}`;
  const dateText = value => value ? new Date(value).toLocaleString("en-GH", {
    dateStyle: "medium",
    timeStyle: "short",
  }) : "Date unavailable";
  const statusText = value => String(value || "pending").replaceAll("_", " ");

  function authMessage(text, error = false) {
    $("#authMessage").textContent = text;
    $("#authMessage").style.color = error ? "#a52a2a" : "#24623a";
  }

  function setBuyerView(view) {
    const activeView = view === "profile" ? "profile" : "orders";
    document.querySelectorAll("[data-account-view]").forEach(link => {
      if (link.dataset.accountView === activeView) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    $("#buyerOrdersView").classList.toggle("active", activeView === "orders");
    $("#buyerProfileView").classList.toggle("active", activeView === "profile");
    document.querySelectorAll("[data-buyer-view]").forEach(button =>
      button.classList.toggle("active", button.dataset.buyerView === activeView)
    );
  }

  function setMode(next) {
    mode = next;
    document.querySelectorAll("[data-auth-mode]").forEach(button =>
      button.classList.toggle("active", button.dataset.authMode === mode)
    );
    $("#authTitle").textContent = mode === "login" ? "Welcome back." : "Join the territory.";
    $("#nameField").hidden = mode !== "register";
    $("#nameField input").required = mode === "register";
    const passwordInput = $("#buyerAuthForm [name=password]");
    passwordInput.type = "password";
    passwordInput.autocomplete = mode === "login" ? "current-password" : "new-password";
    const passwordToggle = $("[data-toggle-password]");
    passwordToggle.textContent = "Show";
    passwordToggle.setAttribute("aria-label", "Show password");
    passwordToggle.setAttribute("aria-pressed", "false");
    $("#authSubmit").innerHTML = mode === "login" ? "SIGN IN <span>→</span>" : "CREATE ACCOUNT <span>→</span>";
    $("#forgotPassword").hidden = mode !== "login";
    authMessage("");
  }

  function showLogin() {
    currentUser = null;
    guestNavigation.hidden = false;
    buyerNavigation.hidden = true;
    $("#authPanel").hidden = false;
    $("#buyerDashboard").hidden = true;
  }

  async function checkAdmin(user) {
    const { data, error } = await supabase
      .from("store_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw error;
    return Boolean(data);
  }

  async function showDashboard(user) {
    currentUser = user;
    guestNavigation.hidden = true;
    buyerNavigation.hidden = false;
    $("#authPanel").hidden = true;
    $("#buyerDashboard").hidden = false;
    $("#buyerGreeting").textContent = `Signed in as ${user.email || ""}`;
    $("#buyerProfileForm [name=name]").value = user.user_metadata?.full_name || "";
    $("#buyerProfileForm [name=email]").value = user.email || "";
    setBuyerView(new URLSearchParams(location.search).get("view"));
    await processPaymentReturn();
  }

  async function loadOrders() {
    const target = $("#buyerOrders");
    const requestId = ++currentOrdersRequest;
    target.innerHTML = '<p class="muted">Loading your orders…</p>';
    const orders = [];
    for (let from = 0; ; from += 500) {
      const { data: page, error } = await supabase
        .from("orders")
        .select("order_id,items,total,payment_status,payment_reference,fulfilment_status,delivery,created_at")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false })
        .order("order_id", { ascending: true })
        .range(from, from + 499);

      if (requestId !== currentOrdersRequest) return;
      if (error) {
        console.error("Could not load order history:", error);
        target.innerHTML = '<p class="account-error">Could not load order history. Please refresh or contact the shop.</p>';
        return;
      }
      orders.push(...page);
      if (page.length < 500) break;
    }
    if (!orders.length) {
      target.innerHTML = '<div class="buyer-empty"><h3>No orders yet</h3><p>Your orders will appear here after checkout.</p><a href="index.html#shop">EXPLORE THE COLLECTION ↗</a></div>';
      return;
    }
    target.innerHTML = orders.map(order => {
      const items = (order.items || []).map(item =>
        `<p>${safe(item.name)} · Size ${safe(item.size)} × ${Number(item.quantity)} — ${money(Number(item.price) * Number(item.quantity))}</p>`
      ).join("");
      const fulfilment = order.fulfilment_status || "received";
      return `<article class="buyer-order">
        <div class="buyer-order-head"><div><h3>ORDER #${safe(order.order_id)}</h3><small>${safe(dateText(order.created_at))}</small></div>
          <div><span class="status-pill ${safe(order.payment_status)}">Payment: ${safe(statusText(order.payment_status))}</span>
          <span class="status-pill ${safe(fulfilment)}">${safe(statusText(fulfilment))}</span></div>
        </div>
        <div class="buyer-order-items">${items}</div>
        <div class="buyer-order-foot"><span>Delivery: ${safe(order.delivery?.name)} · ${safe(order.delivery?.phone)}<br>${safe(order.delivery?.address)}, ${safe(order.delivery?.city)}, ${safe(order.delivery?.region)}</span>
          <strong>${money(order.total)}</strong></div>
      </article>`;
    }).join("");
  }

  async function processPaymentReturn() {
    const params = new URLSearchParams(location.search);
    const reference = params.get("reference") || params.get("trxref");
    if (!reference) return loadOrders();

    params.delete("reference");
    params.delete("trxref");
    const query = params.toString();
    history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
    const target = $("#buyerOrders");
    target.innerHTML = '<p class="muted">Verifying payment…</p>';
    let resultMessage;
    try {
      const { data, error } = await supabase.functions.invoke("verify-payment", {
        body: { reference },
      });
      if (error) throw error;
      const messages = {
        paid: `Payment confirmed. Order reference: ${reference}.`,
        failed: `Payment was not completed. Order reference: ${reference}.`,
        payment_not_confirmed: `We could not confirm this payment. Contact the shop with reference ${reference}.`,
        pending_payment: `Payment is still processing. Order reference: ${reference}.`,
      };
      resultMessage = messages[data.paymentStatus] || `Payment status: ${statusText(data.paymentStatus)}. Reference: ${reference}.`;
      if (data.paymentStatus === "paid") localStorage.removeItem("priest-cart");
    } catch (error) {
      console.error("Payment verification failed:", error);
      resultMessage = "Could not verify payment right now. Refresh your order history to try again.";
    }
    await loadOrders();
    target.insertAdjacentHTML("afterbegin", `<p class="account-error" role="status">${safe(resultMessage)}</p>`);
  }

  document.querySelectorAll("[data-auth-mode]").forEach(button =>
    button.addEventListener("click", () => setMode(button.dataset.authMode))
  );

  $("[data-toggle-password]").addEventListener("click", event => {
    const input = $("#buyerAuthForm [name=password]");
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    event.currentTarget.textContent = visible ? "Hide" : "Show";
    event.currentTarget.setAttribute("aria-label", `${visible ? "Hide" : "Show"} password`);
    event.currentTarget.setAttribute("aria-pressed", String(visible));
  });

  $("#buyerAuthForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim().toLowerCase();
    const password = String(form.get("password"));
    const button = $("#authSubmit");
    button.disabled = true;
    authMessage(mode === "login" ? "Signing in…" : "Creating your account…");
    try {
      const result = mode === "register"
        ? await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: String(form.get("name")).trim() } },
        })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (mode === "register" && !result.data.session) {
        authMessage("Account created. Check your email to confirm it, then sign in.");
      } else if (result.data.user) {
        const isAdmin = await checkAdmin(result.data.user);
        if (isAdmin) location.replace("admin.html");
        else if (new URLSearchParams(location.search).get("return") === "checkout") {
          location.replace("index.html?checkout=1");
        } else {
          await showDashboard(result.data.user);
        }
      }
    } catch (error) {
      console.error("Account sign-in failed:", error);
      authMessage(error.message || "Unable to sign in. Please try again.", true);
    } finally {
      button.disabled = false;
    }
  });

  async function sendReset(email) {
    if (!email) {
      authMessage("Enter your email address first.", true);
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}${location.pathname}?view=profile`,
    });
    if (error) throw error;
  }

  $("#forgotPassword").addEventListener("click", async () => {
    try {
      await sendReset($("#buyerAuthForm [name=email]").value.trim());
      authMessage("Password reset link sent. Check your inbox.");
    } catch (error) {
      authMessage(error.message || "Could not send reset email.", true);
    }
  });

  $("#profilePasswordReset").addEventListener("click", async () => {
    try {
      await sendReset(currentUser.email);
      $("#profileMessage").textContent = "Password reset link sent to your email.";
    } catch (error) {
      $("#profileMessage").textContent = error.message || "Could not send reset email.";
    }
  });

  $("#buyerProfileForm").addEventListener("submit", async event => {
    event.preventDefault();
    const { data, error } = await supabase.auth.updateUser({
      data: { full_name: $("#buyerProfileForm [name=name]").value.trim() },
    });
    if (error) {
      $("#profileMessage").textContent = error.message || "Could not update profile.";
      return;
    }
    currentUser = data.user;
    $("#buyerGreeting").textContent = `Signed in as ${currentUser.email || ""}`;
    $("#profileMessage").textContent = "Profile updated successfully.";
  });

  $("#buyerSignOut").addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      $("#profileMessage").textContent = error.message || "Could not sign out.";
      return;
    }
    showLogin();
    setMode("login");
  });
  $("#refreshBuyerOrders").addEventListener("click", loadOrders);
  document.querySelectorAll("[data-buyer-view]").forEach(button =>
    button.addEventListener("click", () => setBuyerView(button.dataset.buyerView))
  );

  if (!supabase) {
    authMessage("Supabase is not configured. Add the project publishable key.", true);
    $("#authSubmit").disabled = true;
    return;
  }

  supabase.auth.onAuthStateChange((_event, session) => {
    queueMicrotask(async () => {
      const user = session?.user;
      if (!user) {
        showLogin();
        return;
      }
      try {
        if (await checkAdmin(user)) {
          location.replace("admin.html");
          return;
        }
        await showDashboard(user);
      } catch (error) {
        console.error("Could not load customer account:", error);
        showLogin();
        authMessage("Could not load your account. Please try again.", true);
      }
    });
  });
})();
