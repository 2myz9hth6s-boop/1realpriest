# Admin access

The admin page uses Supabase Auth and the `public.store_admins` table. It does
not offer public admin registration: create the account through the normal
Supabase customer sign-up flow, then grant the admin role from the Supabase
SQL Editor using an owner-authorized database session.

1. Confirm the database schema in `supabase/schema.sql` has been applied.
2. Sign up the intended administrator at `account.html` and confirm the email
   if email confirmation is enabled.
3. In the Supabase SQL Editor, find and copy the account's auth user UUID:

   ```sql
   SELECT id, email FROM auth.users WHERE lower(email) = lower('admin@example.com');
   ```

4. Insert that UUID to grant admin access:

   ```sql
   INSERT INTO public.store_admins (user_id)
   VALUES ('PASTE-THE-USER-UUID-HERE')
   ON CONFLICT (user_id) DO NOTHING;
   ```

5. Sign in at `admin.html`. Admins can see orders and update fulfilment status
   only for paid orders. Buyers can read only their own orders. Row-level
   security enforces these restrictions in the database.

Do not expose or share the Supabase service-role key to provision admins or
from browser code. Remove access by deleting that user's row from
`public.store_admins`.
