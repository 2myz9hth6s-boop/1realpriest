import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const catalog: Record<number, { name: string; price: number }> = {
  1: { name: "Power Territory Tee", price: 180 },
  2: { name: "Priest 81 Tee", price: 150 },
  3: { name: "Athletic Priest Set", price: 180 },
  4: { name: "Territory Graphic Tee", price: 150 },
  5: { name: "Black Gold Tee", price: 180 },
  6: { name: "Priest Street Tee", price: 150 },
  7: { name: "Priest Territory Set", price: 180 },
  8: { name: "Core Priest Tee", price: 150 },
  9: { name: "Signature Priest Set", price: 180 },
  10: { name: "Priest Classic Tee", price: 150 },
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const paystackSecret = Deno.env.get("PAYSTACK_SECRET_KEY");
    const siteUrl = Deno.env.get("SITE_URL");
    if (!supabaseUrl || !anonKey || !serviceRoleKey || !paystackSecret || !siteUrl) {
      console.error("Payment function environment is incomplete.");
      return Response.json({ error: "Payment service is not configured." }, { status: 503, headers: corsHeaders });
    }

    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return Response.json({ error: "Sign in to continue." }, { status: 401, headers: corsHeaders });
    }
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return Response.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers: corsHeaders });
    }

    const body = await request.json();
    const cart = body?.cart;
    const deliveryInput = body?.delivery;
    if (!Array.isArray(cart) || cart.length < 1 || cart.length > 50) {
      return Response.json({ error: "Your cart is invalid." }, { status: 400, headers: corsHeaders });
    }
    if (!deliveryInput || typeof deliveryInput !== "object" || Array.isArray(deliveryInput)) {
      return Response.json({ error: "Delivery details are incomplete." }, { status: 400, headers: corsHeaders });
    }

    const delivery = {
      name: String(deliveryInput.name || "").trim(),
      phone: String(deliveryInput.phone || "").trim(),
      email: String(deliveryInput.email || "").trim().toLowerCase(),
      region: String(deliveryInput.region || "").trim(),
      city: String(deliveryInput.city || "").trim(),
      address: String(deliveryInput.address || "").trim(),
    };
    if (
      !delivery.name || delivery.name.length > 120 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(delivery.email) || delivery.email.length > 254 ||
      !delivery.phone || delivery.phone.length > 32 ||
      !delivery.address || delivery.address.length > 500 ||
      delivery.city.length > 100 || delivery.region.length > 100
    ) {
      return Response.json({ error: "Delivery details are invalid." }, { status: 400, headers: corsHeaders });
    }

    let total = 0;
    const items = [];
    for (const item of cart) {
      const product = catalog[Number(item?.id)];
      const quantity = Number(item?.quantity);
      const size = String(item?.size || "M").toUpperCase();
      if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 20 || !["S", "M", "L", "XL"].includes(size)) {
        return Response.json({ error: "A cart item is invalid." }, { status: 400, headers: corsHeaders });
      }
      const lineTotal = product.price * quantity;
      total += lineTotal;
      items.push({ id: Number(item.id), name: product.name, size, quantity, price: product.price, lineTotal });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const reference = `ORD-${crypto.randomUUID().toUpperCase()}`;
    const { error: insertError } = await admin.from("orders").insert({
      order_id: reference,
      user_id: user.id,
      customer_email: user.email || delivery.email,
      items,
      total,
      payment_status: "pending_payment",
      payment_reference: reference,
      fulfilment_status: "received",
      delivery,
    });
    if (insertError) {
      console.error("Could not create order:", insertError.message);
      return Response.json({ error: "Could not save your order. Please try again." }, { status: 500, headers: corsHeaders });
    }

    const paymentResponse = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: `Bearer ${paystackSecret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: delivery.email || user.email,
        amount: Math.round(total * 100),
        currency: "GHS",
        reference,
        metadata: { orderId: reference, userId: user.id },
        callback_url: new URL("account.html", siteUrl).toString(),
      }),
    });
    const payment = await paymentResponse.json();
    if (!paymentResponse.ok || !payment.status || !payment.data?.authorization_url) {
      const { error: updateError } = await admin.from("orders").update({
        payment_status: "failed",
        payment_note: payment.message || "Paystack initialization failed",
        updated_at: new Date().toISOString(),
      }).eq("order_id", reference);
      if (updateError) {
        console.error("Could not mark order payment as failed:", updateError.message);
        return Response.json({ error: "Could not save the payment status. Please contact the shop." }, { status: 500, headers: corsHeaders });
      }
      return Response.json({ error: payment.message || "Could not start payment." }, { status: 502, headers: corsHeaders });
    }

    return Response.json({
      authorizationUrl: payment.data.authorization_url,
      reference,
      orderId: reference,
    }, { headers: corsHeaders });
  } catch (error) {
    console.error("Payment initialization failed:", error);
    return Response.json({ error: "Could not start payment. Please try again." }, { status: 500, headers: corsHeaders });
  }
});
