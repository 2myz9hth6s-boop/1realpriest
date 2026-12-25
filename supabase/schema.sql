CREATE TABLE IF NOT EXISTS public.orders (
  order_id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_email TEXT NOT NULL,
  items JSONB NOT NULL,
  total NUMERIC(12, 2) NOT NULL CHECK (total > 0),
  payment_status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (payment_status IN (
      'pending_payment',
      'paid',
      'failed',
      'payment_not_confirmed'
    )),
  payment_reference TEXT NOT NULL UNIQUE,
  payment_note TEXT,
  fulfilment_status TEXT NOT NULL DEFAULT 'received'
    CHECK (fulfilment_status IN (
      'received',
      'processing',
      'shipped',
      'delivered',
      'cancelled'
    )),
  delivery JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS orders_user_created_at_idx
  ON public.orders (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS orders_created_at_idx
  ON public.orders (created_at DESC);

CREATE TABLE IF NOT EXISTS public.store_admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.is_store_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.store_admins WHERE user_id = auth.uid()
  );
$$;

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_admins ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'orders'
      AND policyname = 'Buyers can read their own orders'
  ) THEN
    CREATE POLICY "Buyers can read their own orders"
      ON public.orders FOR SELECT TO authenticated
      USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'store_admins'
      AND policyname = 'Admins can read store admin list'
  ) THEN
    CREATE POLICY "Admins can read store admin list"
      ON public.store_admins FOR SELECT TO authenticated
      USING (public.is_store_admin());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'orders'
      AND policyname = 'Admins can read all orders'
  ) THEN
    CREATE POLICY "Admins can read all orders"
      ON public.orders FOR SELECT TO authenticated
      USING (public.is_store_admin());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'orders'
      AND policyname = 'Admins can update order delivery'
  ) THEN
    CREATE POLICY "Admins can update order delivery"
      ON public.orders FOR UPDATE TO authenticated
      USING (public.is_store_admin())
      WITH CHECK (public.is_store_admin());
  END IF;
END $$;

REVOKE ALL ON public.orders FROM anon, authenticated;
GRANT SELECT ON public.orders TO authenticated;
GRANT UPDATE (fulfilment_status, updated_at) ON public.orders TO authenticated;
REVOKE ALL ON public.store_admins FROM anon, authenticated;
GRANT SELECT ON public.store_admins TO authenticated;
