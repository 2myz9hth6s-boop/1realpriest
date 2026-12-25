# Supabase and Paystack setup

The checkout uses Supabase Auth and Postgres. Trusted Edge Functions calculate
the order total from the server-side catalog, initialize Paystack transactions,
and verify the result. The browser never receives the Paystack secret or
Supabase service-role key.

## Configure Supabase

1. Confirm that `supabase-config.js` contains the project URL and its
   **publishable** key (legacy anon keys are also accepted). This key is public
   and belongs in the browser. Do not place a service-role key here.
2. Install the Supabase CLI and authenticate with an account authorized for
   this project, then link the repository:

   ```sh
   supabase login
   supabase link --project-ref sswkkkoidocrmnzlisox
   ```
3. Apply `supabase/schema.sql` in the Supabase SQL Editor. Review the SQL and
   confirm it succeeds before deploying the Edge Functions.
4. In Supabase Auth URL Configuration, set the deployed storefront URL and
   allow its `account.html` and `admin.html` paths for redirects. Add
   `http://localhost:5500/**` and `http://localhost:8000/**` as redirect URLs
   for local testing.
5. Add the server-side function secrets (never commit them):

   ```sh
   supabase secrets set PAYSTACK_SECRET_KEY=... SITE_URL=https://your-store.example SITE_ORIGIN=https://your-store.example
   ```

   `SITE_URL` is the absolute storefront base URL used for Paystack's callback
   (for example, `https://your-store.example/`). `SITE_ORIGIN` is its origin
   without a path. For local tests, use the actual local origin.
   For the current local preview on port 5500, set both `SITE_URL` and
   `SITE_ORIGIN` to `http://localhost:5500`.
6. Deploy the functions:

   ```sh
   supabase functions deploy initialize-payment
   supabase functions deploy verify-payment
   supabase functions deploy paystack-webhook
   ```

   `supabase/config.toml` disables JWT verification only for the webhook,
   which authenticates requests using Paystack's HMAC signature. The other
   functions require a signed-in Supabase user.
7. In the Paystack dashboard, add the deployed
   `https://sswkkkoidocrmnzlisox.supabase.co/functions/v1/paystack-webhook`
   URL as the webhook endpoint. Configure the appropriate live or test
   Paystack secret in the Supabase function secrets.
8. Test with Paystack test credentials first. Confirm the order is created,
   checkout redirects to Paystack, the callback verifies payment, and the
   buyer's order history and admin dashboard reflect the result.

The server-side product catalogue is in
`supabase/functions/initialize-payment/index.ts`. Update it whenever product
IDs or prices in `product.js` change; checkout deliberately does not trust
prices sent by the browser.
