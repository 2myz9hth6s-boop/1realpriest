import { createClient } from "npm:@supabase/supabase-js@2";

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret || !supabaseUrl || !serviceRoleKey) {
    console.error("Paystack webhook environment is incomplete.");
    return new Response("Webhook is not configured", { status: 503 });
  }

  const rawBody = await request.text();
  const suppliedSignature = request.headers.get("x-paystack-signature") || "";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const expectedSignature = toHex(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody))),
  );
  if (!/^[a-f0-9]{128}$/i.test(suppliedSignature) ||
      suppliedSignature.toLowerCase() !== expectedSignature) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid payload", { status: 400 });
  }
  const reference = event?.data?.reference;
  if (typeof reference !== "string" || !reference.startsWith("ORD-")) {
    return new Response("Invalid reference", { status: 400 });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (event.event === "charge.failed") {
    const { error } = await admin.from("orders").update({
      payment_status: "failed",
      payment_note: "Paystack reported a failed charge",
      updated_at: new Date().toISOString(),
    }).eq("order_id", reference).eq("payment_status", "pending_payment");
    if (error) {
      console.error("Could not record failed payment:", error.message);
      return new Response("Could not record payment", { status: 500 });
    }
    return new Response("Payment failure recorded", { status: 200 });
  }

  if (event.event !== "charge.success" || event.data?.status !== "success") {
    return new Response("Ignored event", { status: 200 });
  }

  const { data: order, error: orderError } = await admin.from("orders")
    .select("total,payment_status")
    .eq("order_id", reference)
    .maybeSingle();
  if (orderError) {
    console.error("Could not load order for webhook:", orderError.message);
    return new Response("Could not load order", { status: 500 });
  }
  if (!order) return new Response("Order not found", { status: 200 });
  if (order.payment_status === "paid") return new Response("Already recorded", { status: 200 });

  const expectedAmount = Math.round(Number(order.total) * 100);
  if (event.data.currency !== "GHS" || Number(event.data.amount) !== expectedAmount) {
    const { error } = await admin.from("orders").update({
      payment_status: "payment_not_confirmed",
      payment_note: `Amount/currency mismatch: ${event.data.currency} ${event.data.amount}`,
      updated_at: new Date().toISOString(),
    }).eq("order_id", reference).neq("payment_status", "paid");
    if (error) {
      console.error("Could not record payment mismatch:", error.message);
      return new Response("Could not record payment", { status: 500 });
    }
    return new Response("Payment mismatch recorded", { status: 200 });
  }

  const { error } = await admin.from("orders").update({
    payment_status: "paid",
    paid_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("order_id", reference).neq("payment_status", "paid");
  if (error) {
    console.error("Could not record payment:", error.message);
    return new Response("Could not record payment", { status: 500 });
  }
  return new Response("OK", { status: 200 });
});
