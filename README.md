# 1realpriest

PRIEST premium streetwear storefront.

## Local preview

Run `python -m http.server 8000` in the project folder, then open
`http://localhost:8000`.

## Backend

Supabase provides customer authentication, order history, admin access, and
the order database. Supabase Edge Functions initialize and verify Paystack
payments; a signed Paystack webhook updates payment status independently of
the browser. See [PAYSTACK_SETUP.md](./PAYSTACK_SETUP.md) and
[ADMIN_SETUP.md](./ADMIN_SETUP.md) before enabling checkout.

The browser uses the Supabase project URL and public publishable key in
`supabase-config.js`. The publishable key is intended for frontend use. Never
put the Supabase service-role key, database password, or Paystack secret in a
browser file or commit them to the repository.

The legacy Neon project remains linked locally, but this application now uses
Supabase. Firebase app integrations have been removed; Firebase cloud data and
resources were not deleted.
