import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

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
    if (!supabaseUrl || !anonKey || !serviceRoleKey || !paystackSecret) {
      return Response.json({ error: "Payment verification is not configured." }, { status: 503, headers: corsHeaders });
    }

    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return Response.json({ error: "Sign in to verify payment." }, { status: 401, headers: corsHeaders });
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return Response.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers: corsHeaders });
    }

    const { reference } = await request.json();
    if (typeof reference !== "string" || !/^ORD-[A-F0-9-]{36}$/.test(reference)) {
      return Response.json({ error: "Invalid payment reference." }, { status: 400, headers: corsHeaders });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("order_id,total,payment_status")
      .eq("order_id", reference)
      .eq("user_id", user.id)
      .maybeSingle();
    if (orderError) throw orderError;
    if (!order) {
      return Response.json({ error: "Order not found for this account." }, { status: 404, headers: corsHeaders });
    }
    if (order.payment_status === "paid") {
      return Response.json({ paymentStatus: "paid", reference }, { headers: corsHeaders });
    }

    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${paystackSecret}` } },
    );
    const result = await response.json();
    if (!response.ok || !result.status || result.data?.reference !== reference) {
      return Response.json({ error: result.message || "Could not verify payment." }, { status: 502, headers: corsHeaders });
    }

    const transaction = result.data;
    const expectedAmount = Math.round(Number(order.total) * 100);
    if (transaction.status === "success") {
      if (transaction.currency !== "GHS" || Number(transaction.amount) !== expectedAmount) {
        const { error } = await admin.from("orders").update({
          payment_status: "payment_not_confirmed",
          payment_note: `Amount/currency mismatch: ${transaction.currency} ${transaction.amount}`,
          updated_at: new Date().toISOString(),
        }).eq("order_id", reference).neq("payment_status", "paid");
        if (error) throw error;
        return Response.json({ paymentStatus: "payment_not_confirmed", reference }, { headers: corsHeaders });
      }

      const { error } = await admin.from("orders").update({
        payment_status: "paid",
        paid_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("order_id", reference).eq("user_id", user.id);
      if (error) throw error;
      return Response.json({ paymentStatus: "paid", reference }, { headers: corsHeaders });
    }

    if (["failed", "abandoned"].includes(transaction.status)) {
      const { error } = await admin.from("orders").update({
        payment_status: "failed",
        payment_note: `Paystack status: ${transaction.status}`,
        updated_at: new Date().toISOString(),
      }).eq("order_id", reference).eq("user_id", user.id).eq("payment_status", "pending_payment");
      if (error) throw error;
      return Response.json({ paymentStatus: "failed", reference }, { headers: corsHeaders });
    }

    return Response.json({ paymentStatus: "pending_payment", reference }, { headers: corsHeaders });
  } catch (error) {
    console.error("Payment verification failed:", error);
    return Response.json({ error: "Could not verify payment. Please try again." }, { status: 500, headers: corsHeaders });
  }
});
