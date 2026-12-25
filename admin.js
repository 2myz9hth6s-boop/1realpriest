(() => {
  const $ = selector => document.querySelector(selector);
  const supabase = window.priestSupabase;
  const money = value => `GH₵${Number(value || 0).toLocaleString("en-GH", { maximumFractionDigits: 2 })}`;
  const statusText = value => String(value || "pending").replaceAll("_", " ");
  const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
  const dateText = value => value ? new Date(value).toLocaleString() : "—";
  let orders = [];
  let ordersRequestId = 0;

  const message = (text, error = false) => {
    $("#dashboardMessage").textContent = text;
    $("#dashboardMessage").classList.toggle("error", error);
  };

  function showLogin() {
    $("#loginScreen").hidden = false;
    $("#dashboard").hidden = true;
    $("#adminHeader").hidden = true;
    $('[data-layout="guest"]').hidden = false;
    $('[data-layout="admin"]').hidden = true;
  }

  function showDashboard(user) {
    $("#loginScreen").hidden = true;
    $("#dashboard").hidden = false;
    $("#adminHeader").hidden = false;
    $('[data-layout="guest"]').hidden = true;
    $('[data-layout="admin"]').hidden = false;
    $("#signedInEmail").textContent = user.email || "";
    $("#profileEmail").textContent = user.email || "";
    renderProducts();
    loadOrders();
  }

  async function isStoreAdmin(user) {
    const { data, error } = await supabase.from("store_admins")
      .select("user_id").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    return Boolean(data);
  }

  function renderProducts() {
    $("#adminProducts").innerHTML = (window.priestProducts || []).map(product =>
      `<tr><td>${safe(product.name)}</td><td>${safe(product.category)}</td><td>${money(product.price)}</td></tr>`
    ).join("");
  }

  async function loadOrders() {
    const requestId = ++ordersRequestId;
    message("Loading orders…");
    $("#refreshOrders").disabled = true;
    const allOrders = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await supabase.from("orders")
        .select("order_id,user_id,customer_email,items,total,payment_status,payment_reference,fulfilment_status,delivery,created_at")
        .order("created_at", { ascending: false })
        .order("order_id", { ascending: true })
        .range(from, from + 499);
      if (requestId !== ordersRequestId) return;
      if (error) {
        console.error("Could not load admin orders:", error);
        message("Could not load orders. Check the Supabase schema and admin access.", true);
        $("#refreshOrders").disabled = false;
        return;
      }
      allOrders.push(...data);
      if (data.length < 500) break;
    }
    orders = allOrders;
    render();
    message(`${orders.length} order(s) loaded.`);
    $("#refreshOrders").disabled = false;
  }

  function render() {
    const paid = orders.filter(order => order.payment_status === "paid");
    $("#totalOrders").textContent = orders.length;
    $("#paidOrders").textContent = paid.length;
    $("#pendingOrders").textContent = orders.filter(order =>
      order.payment_status === "pending_payment"
    ).length;
    $("#totalRevenue").textContent = money(paid.reduce((sum, order) => sum + Number(order.total || 0), 0));
    $("#recentOrders").innerHTML = orders.slice(0, 8).map(order =>
      `<tr><td>#${safe(order.order_id)}</td><td>${safe(order.delivery?.name)}</td><td>${money(order.total)}</td><td><span class="status ${safe(order.payment_status)}">${safe(statusText(order.payment_status))}</span></td><td>${safe(dateText(order.created_at))}</td></tr>`
    ).join("") || '<tr><td colspan="5">No orders yet.</td></tr>';
    renderAll();
  }

  function renderAll() {
    const filter = $("#orderFilter").value;
    const visible = orders.filter(order =>
      filter === "all" || order.payment_status === filter
    );
    const fulfilmentOptions = ["received", "processing", "shipped", "delivered", "cancelled"];
    $("#allOrders").innerHTML = visible.map(order => {
      const itemText = (order.items || []).map(item =>
        `${safe(item.name)} · ${safe(item.size)} × ${safe(item.quantity)}`
      ).join("<br>");
      const delivery = order.delivery || {};
      const current = order.fulfilment_status || "received";
      const fulfilmentControl = order.payment_status === "paid"
        ? `<select class="order-status" data-order-status="${safe(order.order_id)}" aria-label="Delivery status for ${safe(order.order_id)}">
             ${fulfilmentOptions.map(status => `<option value="${status}" ${current === status ? "selected" : ""}>${status}</option>`).join("")}
           </select>`
        : "—";
      return `<tr>
        <td><strong>#${safe(order.order_id)}</strong><small>${safe(dateText(order.created_at))}</small><small>Ref: ${safe(order.payment_reference || order.order_id)}</small></td>
        <td><strong>${safe(delivery.name)}</strong><small>${safe(delivery.phone)} · ${safe(delivery.email)}</small><small>${safe(delivery.address)}, ${safe(delivery.city)}, ${safe(delivery.region)}</small></td>
        <td>${itemText || "—"}</td><td>${money(order.total)}</td>
        <td><span class="status ${safe(order.payment_status)}">${safe(statusText(order.payment_status))}</span></td>
        <td>${fulfilmentControl}</td>
      </tr>`;
    }).join("") || '<tr><td colspan="6">No matching orders.</td></tr>';
  }

  $("#loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("#loginButton");
    const errorBox = $("#loginError");
    errorBox.textContent = "";
    button.disabled = true;
    button.textContent = "Signing in…";
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: $("#adminEmail").value.trim().toLowerCase(),
        password: $("#adminPassword").value,
      });
      if (error) throw error;
      if (!await isStoreAdmin(data.user)) {
        await supabase.auth.signOut();
        throw new Error("This account is not an authorized store administrator.");
      }
      showDashboard(data.user);
    } catch (error) {
      errorBox.textContent = error.message || "Unable to sign in.";
    } finally {
      button.disabled = false;
      button.textContent = "Sign in securely";
    }
  });

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) message(error.message || "Could not sign out.", true);
  }

  $("#adminSignOut").addEventListener("click", signOut);
  $("#refreshOrders").addEventListener("click", loadOrders);
  $("#orderFilter").addEventListener("change", renderAll);

  document.querySelectorAll(".admin-nav").forEach(button =>
    button.addEventListener("click", () => {
      document.querySelectorAll(".admin-nav").forEach(item => {
        const active = item.dataset.view === button.dataset.view;
        item.classList.toggle("active", active);
        if (active) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
      });
      document.querySelectorAll(".admin-view").forEach(view =>
        view.classList.toggle("active", view.id === `view-${button.dataset.view}`)
      );
      $("#pageTitle").textContent = ({
        dashboard: "Dashboard.", orders: "Orders.", products: "Product.",
      })[button.dataset.view];
    })
  );

  $("#allOrders").addEventListener("change", async event => {
    const control = event.target.closest("[data-order-status]");
    if (!control) return;
    control.disabled = true;
    const { error } = await supabase.from("orders")
      .update({ fulfilment_status: control.value, updated_at: new Date().toISOString() })
      .eq("order_id", control.dataset.orderStatus)
      .eq("payment_status", "paid");
    if (error) {
      console.error("Could not update delivery status:", error);
      message("Could not update delivery status.", true);
      control.disabled = false;
      return;
    }
    await loadOrders();
  });

  if (!supabase) {
    $("#loginError").textContent = "Supabase is not configured. Add the project publishable key.";
    $("#loginButton").disabled = true;
    return;
  }

  supabase.auth.onAuthStateChange((_event, session) => {
    queueMicrotask(async () => {
      if (!session?.user) {
        showLogin();
        return;
      }
      try {
        if (await isStoreAdmin(session.user)) showDashboard(session.user);
        else {
          await supabase.auth.signOut();
          showLogin();
          $("#loginError").textContent = "This account is not an authorized store administrator.";
        }
      } catch (error) {
        console.error("Could not verify admin role:", error);
        showLogin();
        $("#loginError").textContent = "Could not verify administrator access.";
      }
    });
  });
})();
