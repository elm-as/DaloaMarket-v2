-- DaloaFood : restaurants, menus et commandes de repas.
-- Une commande food est une ligne de public.orders avec order_type = 'food'.
-- Elle réutilise delivery_assignments, escrow et payouts.

-- 1. Réglages (miroir de PRICING_CONFIG.food dans packages/config/src/pricing.ts)
INSERT INTO public.system_settings (key, value)
VALUES ('food_config', jsonb_build_object(
  'commission_rate', 0.10,
  'service_fee', 0,
  'accept_timeout_min', 5,
  'payment_timeout_min', 30,
  'max_km', 15,
  'road_factor', 1.3
))
ON CONFLICT (key) DO NOTHING;

-- 2. Tables
CREATE TABLE IF NOT EXISTS public.restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  slug text UNIQUE,
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  cuisine text,
  photo_url text,
  cover_url text,
  district text,
  address text,
  lat double precision,
  lng double precision,
  whatsapp_phone text,
  opening_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_open boolean NOT NULL DEFAULT false,
  prep_minutes integer NOT NULL DEFAULT 20 CHECK (prep_minutes BETWEEN 5 AND 120),
  min_order integer NOT NULL DEFAULT 0 CHECK (min_order >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended')),
  rating numeric(2,1),
  rating_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS restaurants_owner_idx ON public.restaurants(owner_id);
CREATE INDEX IF NOT EXISTS restaurants_active_idx ON public.restaurants(status, is_open);

CREATE TABLE IF NOT EXISTS public.menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS menu_categories_resto_idx ON public.menu_categories(restaurant_id, position);

-- options : [{"id":"taille","label":"Taille","required":true,"multi":false,
--             "choices":[{"id":"grand","label":"Grand","price":500}]}]
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.menu_categories(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  description text CHECK (description IS NULL OR char_length(description) <= 300),
  price integer NOT NULL CHECK (price > 0),
  photo_url text,
  available boolean NOT NULL DEFAULT true,
  options jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(options) = 'array'),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS menu_items_resto_idx ON public.menu_items(restaurant_id, category_id, position);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS restaurant_id uuid REFERENCES public.restaurants(id),
  ADD COLUMN IF NOT EXISTS food_status text CHECK (food_status IS NULL OR food_status IN
    ('awaiting_payment', 'received', 'accepted', 'ready', 'picked_up', 'delivered', 'cancelled')),
  ADD COLUMN IF NOT EXISTS food_accept_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS food_note text CHECK (food_note IS NULL OR char_length(food_note) <= 300);
CREATE INDEX IF NOT EXISTS orders_restaurant_idx ON public.orders(restaurant_id, created_at DESC) WHERE restaurant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_food_pending_idx ON public.orders(food_status, food_accept_deadline) WHERE order_type = 'food';

CREATE TABLE IF NOT EXISTS public.food_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  name text NOT NULL,
  unit_price integer NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  line_amount integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS food_order_items_order_idx ON public.food_order_items(order_id);

CREATE TABLE IF NOT EXISTS public.food_order_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status text NOT NULL,
  actor uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS food_order_events_order_idx ON public.food_order_events(order_id, created_at);

-- 3. Triggers restaurants : slug, updated_at, colonnes protégées
CREATE OR REPLACE FUNCTION public.fn_restaurant_before_write()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE v_base text; v_try text; n int := 0;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.slug IS NULL THEN
    v_base := trim(both '-' from regexp_replace(lower(translate(NEW.name,
      'àâäáãçéèêëíìîïñóòôöõúùûüýÿ', 'aaaaaceeeeiiiinooooouuuuyy')), '[^a-z0-9]+', '-', 'g'));
    IF v_base = '' THEN v_base := 'resto'; END IF;
    v_try := v_base;
    WHILE EXISTS (SELECT 1 FROM public.restaurants WHERE slug = v_try AND id <> NEW.id) LOOP
      n := n + 1; v_try := v_base || '-' || n;
    END LOOP;
    NEW.slug := v_try;
  END IF;

  IF current_user IN ('authenticated', 'anon') AND NOT public.is_admin_or_service_role() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.owner_id := auth.uid();
      NEW.status := 'pending';
      NEW.rating := NULL;
      NEW.rating_count := 0;
    ELSE
      NEW.owner_id := OLD.owner_id;
      NEW.status := OLD.status;
      NEW.rating := OLD.rating;
      NEW.rating_count := OLD.rating_count;
      NEW.created_at := OLD.created_at;
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS restaurants_before_write ON public.restaurants;
CREATE TRIGGER restaurants_before_write BEFORE INSERT OR UPDATE ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.fn_restaurant_before_write();

CREATE OR REPLACE FUNCTION public.fn_touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

DROP TRIGGER IF EXISTS menu_items_touch ON public.menu_items;
CREATE TRIGGER menu_items_touch BEFORE UPDATE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 4. RLS
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_order_events ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.fn_is_restaurant_owner(p_restaurant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.restaurants WHERE id = p_restaurant AND owner_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.fn_restaurant_visible(p_restaurant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.restaurants
                  WHERE id = p_restaurant AND (status = 'active' OR owner_id = auth.uid()));
$$;

CREATE OR REPLACE FUNCTION public.fn_can_see_food_order(p_order uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT public.is_admin_or_service_role() OR EXISTS (
    SELECT 1 FROM public.orders o
     WHERE o.id = p_order
       AND (o.buyer_id = auth.uid() OR o.seller_id = auth.uid()
            OR EXISTS (SELECT 1 FROM public.delivery_assignments da
                         JOIN public.delivery_persons dp ON dp.id = da.delivery_person_id
                        WHERE da.order_id = o.id AND dp.user_id = auth.uid())));
$$;

DROP POLICY IF EXISTS restaurants_select ON public.restaurants;
CREATE POLICY restaurants_select ON public.restaurants FOR SELECT
  USING (status = 'active' OR owner_id = auth.uid() OR public.is_admin_or_service_role());
DROP POLICY IF EXISTS restaurants_insert ON public.restaurants;
CREATE POLICY restaurants_insert ON public.restaurants FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS restaurants_update ON public.restaurants;
CREATE POLICY restaurants_update ON public.restaurants FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin_or_service_role())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin_or_service_role());

DROP POLICY IF EXISTS menu_categories_select ON public.menu_categories;
CREATE POLICY menu_categories_select ON public.menu_categories FOR SELECT
  USING (public.fn_restaurant_visible(restaurant_id) OR public.is_admin_or_service_role());
DROP POLICY IF EXISTS menu_categories_write ON public.menu_categories;
CREATE POLICY menu_categories_write ON public.menu_categories FOR ALL TO authenticated
  USING (public.fn_is_restaurant_owner(restaurant_id))
  WITH CHECK (public.fn_is_restaurant_owner(restaurant_id));

DROP POLICY IF EXISTS menu_items_select ON public.menu_items;
CREATE POLICY menu_items_select ON public.menu_items FOR SELECT
  USING (public.fn_restaurant_visible(restaurant_id) OR public.is_admin_or_service_role());
DROP POLICY IF EXISTS menu_items_write ON public.menu_items;
CREATE POLICY menu_items_write ON public.menu_items FOR ALL TO authenticated
  USING (public.fn_is_restaurant_owner(restaurant_id))
  WITH CHECK (public.fn_is_restaurant_owner(restaurant_id)
              AND (category_id IS NULL OR EXISTS (SELECT 1 FROM public.menu_categories c
                    WHERE c.id = category_id AND c.restaurant_id = menu_items.restaurant_id)));

DROP POLICY IF EXISTS food_order_items_select ON public.food_order_items;
CREATE POLICY food_order_items_select ON public.food_order_items FOR SELECT
  USING (public.fn_can_see_food_order(order_id));
DROP POLICY IF EXISTS food_order_events_select ON public.food_order_events;
CREATE POLICY food_order_events_select ON public.food_order_events FOR SELECT
  USING (public.fn_can_see_food_order(order_id));

GRANT SELECT ON public.restaurants, public.menu_categories, public.menu_items TO anon, authenticated;
GRANT INSERT, UPDATE ON public.restaurants TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.menu_categories, public.menu_items TO authenticated;
GRANT SELECT ON public.food_order_items, public.food_order_events TO authenticated;

-- 5. Annulation interne (refus, délai dépassé, client) avec remboursement
CREATE OR REPLACE FUNCTION public.fn_food_cancel(p_order_id uuid, p_reason text, p_actor uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_order record; v_escrow record; v_buyer record; v_phone text;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND order_type = 'food' FOR UPDATE;
  IF NOT FOUND OR v_order.status NOT IN ('pending', 'paid') THEN RETURN false; END IF;

  SELECT * INTO v_escrow FROM public.escrow_transactions
   WHERE order_id = p_order_id AND status IN ('funded', 'held') LIMIT 1;
  IF v_escrow.id IS NOT NULL THEN
    SELECT * INTO v_buyer FROM public.users WHERE id = v_order.buyer_id;
    v_phone := COALESCE(NULLIF(v_buyer.payout_number, ''), NULLIF(v_buyer.phone, ''));
    IF v_phone IS NOT NULL THEN
      INSERT INTO public.payouts (user_id, escrow_id, amount, recipient_phone, withdraw_mode,
                                  type, status, scheduled_for, idempotency_key)
      VALUES (v_order.buyer_id, v_escrow.id, v_escrow.total_amount, v_phone,
              COALESCE(NULLIF(v_buyer.payout_network, ''), 'orange-money-ci'),
              'refund', 'pending', now(), 'payout_' || p_order_id || '_food_cancel')
      ON CONFLICT DO NOTHING;
    END IF;
    UPDATE public.escrow_transactions SET status = 'refunded', refunded_at = now(), updated_at = now()
     WHERE id = v_escrow.id;
  END IF;

  UPDATE public.orders SET status = 'cancelled', food_status = 'cancelled',
         cancel_reason = 'food:' || p_reason, updated_at = now()
   WHERE id = p_order_id;
  UPDATE public.delivery_assignments SET status = 'cancelled', updated_at = now()
   WHERE order_id = p_order_id AND status IN ('pending_seller_confirmation', 'awaiting_pickup', 'accepted');
  INSERT INTO public.food_order_events (order_id, status, actor, note)
  VALUES (p_order_id, 'cancelled', p_actor, p_reason);

  PERFORM public.fn_notify_user(v_order.buyer_id, 'order', 'Commande annulée',
    CASE p_reason
      WHEN 'restaurant_rejected' THEN 'Le restaurant ne peut pas préparer votre commande.'
      WHEN 'restaurant_timeout' THEN 'Le restaurant n''a pas répondu à temps.'
      WHEN 'payment_timeout' THEN 'Le paiement n''a pas été reçu.'
      ELSE 'Votre commande est annulée.' END
    || CASE WHEN v_escrow.id IS NOT NULL THEN ' Vous êtes remboursé.' ELSE '' END,
    '/food/commande/' || p_order_id, jsonb_build_object('order_id', p_order_id), true);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.fn_food_cancel(uuid, text, uuid) FROM PUBLIC, anon, authenticated;

-- 6. Passer une commande
-- p_items : [{"menu_item_id": "...", "quantity": 2, "options": ["grand", "piment"]}]
CREATE OR REPLACE FUNCTION public.food_place_order(
  p_restaurant_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_delivery_address text,
  p_delivery_lat double precision,
  p_delivery_lng double precision,
  p_note text DEFAULT NULL
) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_buyer uuid := auth.uid();
  v_cfg jsonb;
  v_resto record;
  v_line jsonb;
  v_item record;
  v_qty int;
  v_unit int;
  v_opts jsonb;
  v_group jsonb;
  v_picked jsonb;
  v_lines jsonb := '[]'::jsonb;
  v_product int := 0;
  v_km numeric;
  v_fee int;
  v_service int;
  v_commission int;
  v_total int;
  v_order_id uuid;
BEGIN
  IF v_buyer IS NULL THEN RETURN json_build_object('success', false, 'reason', 'unauthenticated'); END IF;
  IF p_payment_method NOT IN ('cod', 'online') THEN
    RETURN json_build_object('success', false, 'reason', 'unsupported_payment_method');
  END IF;
  IF p_payment_method = 'cod' AND EXISTS (SELECT 1 FROM public.users WHERE id = v_buyer
       AND cod_blocked_until IS NOT NULL AND cod_blocked_until > now()) THEN
    RETURN json_build_object('success', false, 'reason', 'cod_blocked');
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0
     OR jsonb_array_length(p_items) > 30 THEN
    RETURN json_build_object('success', false, 'reason', 'empty_cart');
  END IF;
  IF p_delivery_lat IS NULL OR p_delivery_lng IS NULL THEN
    RETURN json_build_object('success', false, 'reason', 'missing_location');
  END IF;

  SELECT value INTO v_cfg FROM public.system_settings WHERE key = 'food_config';
  v_cfg := COALESCE(v_cfg, '{}'::jsonb);

  SELECT * INTO v_resto FROM public.restaurants WHERE id = p_restaurant_id;
  IF NOT FOUND OR v_resto.status <> 'active' THEN
    RETURN json_build_object('success', false, 'reason', 'restaurant_unavailable');
  END IF;
  IF NOT v_resto.is_open THEN RETURN json_build_object('success', false, 'reason', 'restaurant_closed'); END IF;
  IF v_resto.owner_id = v_buyer THEN RETURN json_build_object('success', false, 'reason', 'own_restaurant'); END IF;
  IF v_resto.lat IS NULL OR v_resto.lng IS NULL THEN
    RETURN json_build_object('success', false, 'reason', 'restaurant_unavailable');
  END IF;

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    SELECT * INTO v_item FROM public.menu_items
     WHERE id = (v_line->>'menu_item_id')::uuid AND restaurant_id = p_restaurant_id;
    IF NOT FOUND OR NOT v_item.available THEN
      RETURN json_build_object('success', false, 'reason', 'item_unavailable', 'menu_item_id', v_line->>'menu_item_id');
    END IF;
    v_qty := LEAST(GREATEST(COALESCE((v_line->>'quantity')::int, 1), 1), 50);
    v_unit := v_item.price;
    v_opts := '[]'::jsonb;

    FOR v_group IN SELECT * FROM jsonb_array_elements(v_item.options) LOOP
      SELECT COALESCE(jsonb_agg(c), '[]'::jsonb) INTO v_picked
        FROM jsonb_array_elements(v_group->'choices') c
       WHERE COALESCE(v_line->'options', '[]'::jsonb) ? (c->>'id');
      IF COALESCE((v_group->>'required')::boolean, false) AND jsonb_array_length(v_picked) = 0 THEN
        RETURN json_build_object('success', false, 'reason', 'option_required',
                                 'menu_item_id', v_item.id, 'option', v_group->>'id');
      END IF;
      IF NOT COALESCE((v_group->>'multi')::boolean, false) AND jsonb_array_length(v_picked) > 1 THEN
        v_picked := jsonb_build_array(v_picked->0);
      END IF;
      v_unit := v_unit + COALESCE((SELECT SUM(COALESCE((c->>'price')::int, 0)) FROM jsonb_array_elements(v_picked) c), 0);
      v_opts := v_opts || (SELECT COALESCE(jsonb_agg(jsonb_build_object('group', v_group->>'label',
                 'label', c->>'label', 'price', COALESCE((c->>'price')::int, 0))), '[]'::jsonb)
                 FROM jsonb_array_elements(v_picked) c);
    END LOOP;

    v_lines := v_lines || jsonb_build_object('menu_item_id', v_item.id, 'name', v_item.name,
      'unit_price', v_unit, 'quantity', v_qty, 'options', v_opts, 'line_amount', v_unit * v_qty);
    v_product := v_product + v_unit * v_qty;
  END LOOP;

  IF v_product < v_resto.min_order THEN
    RETURN json_build_object('success', false, 'reason', 'below_min_order', 'min_order', v_resto.min_order);
  END IF;

  v_km := earth_distance(ll_to_earth(v_resto.lat, v_resto.lng), ll_to_earth(p_delivery_lat, p_delivery_lng)) / 1000.0
          * COALESCE((v_cfg->>'road_factor')::numeric, 1.3);
  IF v_km > COALESCE((v_cfg->>'max_km')::numeric, 15) THEN
    RETURN json_build_object('success', false, 'reason', 'too_far');
  END IF;
  v_km := round(GREATEST(v_km, 0.5), 2);
  v_fee := public.fn_delivery_fee(v_km);
  v_service := COALESCE((v_cfg->>'service_fee')::int, 0);
  v_commission := round(v_product * COALESCE((v_cfg->>'commission_rate')::numeric, 0.10));
  v_total := v_product + v_fee + v_service;

  INSERT INTO public.orders (
    buyer_id, seller_id, listing_id, quantity, product_amount, delivery_fee, platform_commission,
    reserve_fee, total_amount, status, delivery_mode, payment_method, delivery_address,
    delivery_lat, delivery_lng, distance_km, order_type, restaurant_id, food_status,
    food_accept_deadline, food_note
  ) VALUES (
    v_buyer, v_resto.owner_id, NULL, 1, v_product, v_fee, v_commission,
    v_service, v_total, 'pending', 'delivery', p_payment_method,
    COALESCE(NULLIF(trim(p_delivery_address), ''), 'Daloa'),
    p_delivery_lat, p_delivery_lng, v_km, 'food', v_resto.id,
    CASE WHEN p_payment_method = 'cod' THEN 'received' ELSE 'awaiting_payment' END,
    CASE WHEN p_payment_method = 'cod'
         THEN now() + make_interval(mins => COALESCE((v_cfg->>'accept_timeout_min')::int, 5)) END,
    NULLIF(left(trim(COALESCE(p_note, '')), 300), '')
  ) RETURNING id INTO v_order_id;

  INSERT INTO public.food_order_items (order_id, menu_item_id, name, unit_price, quantity, options, line_amount)
  SELECT v_order_id, (l->>'menu_item_id')::uuid, l->>'name', (l->>'unit_price')::int,
         (l->>'quantity')::int, l->'options', (l->>'line_amount')::int
    FROM jsonb_array_elements(v_lines) l;

  INSERT INTO public.delivery_assignments (
    order_id, seller_id, is_private, status, pickup_confirmed_by_seller,
    pickup_location, dropoff_location, delivery_price, pickup_otp, delivery_otp,
    pickup_lat, pickup_lng, dropoff_lat, dropoff_lng, package_type, package_description
  ) VALUES (
    v_order_id, v_resto.owner_id, true, 'pending_seller_confirmation', false,
    v_resto.name || COALESCE(', ' || v_resto.address, ''),
    COALESCE(NULLIF(trim(p_delivery_address), ''), 'Daloa'), v_fee,
    lpad((floor(random() * 1000000))::int::text, 6, '0'),
    lpad((floor(random() * 1000000))::int::text, 6, '0'),
    v_resto.lat, v_resto.lng, p_delivery_lat, p_delivery_lng, 'food', 'Repas : ' || v_resto.name
  );

  INSERT INTO public.food_order_events (order_id, status, actor)
  VALUES (v_order_id, CASE WHEN p_payment_method = 'cod' THEN 'received' ELSE 'awaiting_payment' END, v_buyer);

  IF p_payment_method = 'cod' THEN
    PERFORM public.fn_food_notify_restaurant(v_order_id);
  END IF;

  RETURN json_build_object('success', true, 'order_id', v_order_id, 'product_amount', v_product,
    'delivery_fee', v_fee, 'service_fee', v_service, 'total_amount', v_total,
    'payment_required', p_payment_method = 'online');
END $$;

-- Alerte au resto (notification dans l'app ; WhatsApp branché à l'étape 2)
CREATE OR REPLACE FUNCTION public.fn_food_notify_restaurant(p_order_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_o record; v_n int;
BEGIN
  SELECT o.*, r.name AS resto_name INTO v_o FROM public.orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id WHERE o.id = p_order_id;
  SELECT COALESCE(SUM(quantity), 0) INTO v_n FROM public.food_order_items WHERE order_id = p_order_id;
  PERFORM public.fn_notify_user(v_o.seller_id, 'order', 'Nouvelle commande : ' || v_n || ' plat(s)',
    public.fn_fcfa(v_o.product_amount) || ' · à accepter vite', '/resto/commandes',
    jsonb_build_object('order_id', p_order_id, 'food', true), true);
EXCEPTION WHEN others THEN
  RAISE WARNING 'fn_food_notify_restaurant: %', sqlerrm;
END $$;
REVOKE ALL ON FUNCTION public.fn_food_notify_restaurant(uuid) FROM PUBLIC, anon, authenticated;

-- 7. Réponse du resto
CREATE OR REPLACE FUNCTION public.food_restaurant_respond(p_order_id uuid, p_accept boolean, p_reason text DEFAULT NULL)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_o record;
BEGIN
  SELECT o.* INTO v_o FROM public.orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id
   WHERE o.id = p_order_id AND o.order_type = 'food' AND r.owner_id = auth.uid()
   FOR UPDATE OF o;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'reason', 'order_not_found'); END IF;
  IF v_o.food_status <> 'received' THEN
    RETURN json_build_object('success', false, 'reason', 'invalid_status', 'food_status', v_o.food_status);
  END IF;

  IF NOT p_accept THEN
    PERFORM public.fn_food_cancel(p_order_id, 'restaurant_rejected', auth.uid());
    RETURN json_build_object('success', true, 'food_status', 'cancelled');
  END IF;
  IF v_o.food_accept_deadline IS NOT NULL AND v_o.food_accept_deadline < now() THEN
    PERFORM public.fn_food_cancel(p_order_id, 'restaurant_timeout', NULL);
    RETURN json_build_object('success', false, 'reason', 'expired');
  END IF;

  UPDATE public.orders SET food_status = 'accepted', updated_at = now() WHERE id = p_order_id;
  UPDATE public.delivery_assignments
     SET status = 'awaiting_pickup', is_private = false,
         pickup_confirmed_by_seller = true, pickup_confirmed_at = now(), updated_at = now()
   WHERE order_id = p_order_id AND status = 'pending_seller_confirmation';
  INSERT INTO public.food_order_events (order_id, status, actor) VALUES (p_order_id, 'accepted', auth.uid());
  PERFORM public.fn_notify_user(v_o.buyer_id, 'order', 'Commande acceptée',
    'Le restaurant prépare votre repas.', '/food/commande/' || p_order_id,
    jsonb_build_object('order_id', p_order_id), true);
  RETURN json_build_object('success', true, 'food_status', 'accepted');
END $$;

-- 8. Plat prêt
CREATE OR REPLACE FUNCTION public.food_mark_ready(p_order_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_o record;
BEGIN
  SELECT o.* INTO v_o FROM public.orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id
   WHERE o.id = p_order_id AND o.order_type = 'food' AND r.owner_id = auth.uid()
   FOR UPDATE OF o;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'reason', 'order_not_found'); END IF;
  IF v_o.food_status <> 'accepted' THEN
    RETURN json_build_object('success', false, 'reason', 'invalid_status', 'food_status', v_o.food_status);
  END IF;
  UPDATE public.orders SET food_status = 'ready', updated_at = now() WHERE id = p_order_id;
  INSERT INTO public.food_order_events (order_id, status, actor) VALUES (p_order_id, 'ready', auth.uid());
  RETURN json_build_object('success', true, 'food_status', 'ready');
END $$;

-- 9. Annulation par le client, tant que le resto n'a pas accepté
CREATE OR REPLACE FUNCTION public.food_cancel_by_buyer(p_order_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_o record;
BEGIN
  SELECT * INTO v_o FROM public.orders
   WHERE id = p_order_id AND order_type = 'food' AND buyer_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'reason', 'order_not_found'); END IF;
  IF v_o.food_status NOT IN ('awaiting_payment', 'received') THEN
    RETURN json_build_object('success', false, 'reason', 'already_accepted');
  END IF;
  PERFORM public.fn_food_cancel(p_order_id, 'buyer_cancelled', auth.uid());
  RETURN json_build_object('success', true);
END $$;

-- 10. Suivi automatique : paiement reçu, course récupérée, livrée
CREATE OR REPLACE FUNCTION public.fn_food_order_status_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_timeout int;
BEGIN
  IF NEW.order_type <> 'food' OR NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NULL; END IF;

  IF NEW.status = 'paid' AND OLD.food_status = 'awaiting_payment' THEN
    SELECT COALESCE((value->>'accept_timeout_min')::int, 5) INTO v_timeout
      FROM public.system_settings WHERE key = 'food_config';
    UPDATE public.orders SET food_status = 'received',
           food_accept_deadline = now() + make_interval(mins => COALESCE(v_timeout, 5))
     WHERE id = NEW.id;
    INSERT INTO public.food_order_events (order_id, status) VALUES (NEW.id, 'received');
    PERFORM public.fn_food_notify_restaurant(NEW.id);
  ELSIF NEW.status = 'in_transit' AND OLD.food_status IN ('accepted', 'ready') THEN
    UPDATE public.orders SET food_status = 'picked_up' WHERE id = NEW.id;
    INSERT INTO public.food_order_events (order_id, status) VALUES (NEW.id, 'picked_up');
    PERFORM public.fn_notify_user(NEW.buyer_id, 'order', 'Votre repas est en route',
      'Le livreur arrive.', '/food/commande/' || NEW.id, jsonb_build_object('order_id', NEW.id), true);
  ELSIF NEW.status IN ('delivered', 'completed') AND COALESCE(OLD.food_status, '') <> 'delivered' THEN
    UPDATE public.orders SET food_status = 'delivered' WHERE id = NEW.id;
    INSERT INTO public.food_order_events (order_id, status) VALUES (NEW.id, 'delivered');
    PERFORM public.fn_notify_user(NEW.buyer_id, 'order_ok', 'Bon appétit !',
      'Votre commande est livrée.', '/food/commande/' || NEW.id, jsonb_build_object('order_id', NEW.id), true);
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS orders_food_status_sync ON public.orders;
CREATE TRIGGER orders_food_status_sync AFTER UPDATE OF status ON public.orders
  FOR EACH ROW WHEN (NEW.order_type = 'food') EXECUTE FUNCTION public.fn_food_order_status_sync();

-- Les notifications marketplace ignorent les commandes food (elles ont les leurs).
DO $$
DECLARE v_def text;
BEGIN
  v_def := pg_get_functiondef('public.trg_notify_orders'::regproc);
  IF position('''express'', ''food''' in v_def) = 0 THEN
    v_def := replace(v_def,
      'if coalesce(new.order_type, ''marketplace'') = ''express'' then',
      'if coalesce(new.order_type, ''marketplace'') in (''express'', ''food'') then');
    EXECUTE v_def;
  END IF;
END $$;

-- 11. Expiration (cron chaque minute)
CREATE OR REPLACE FUNCTION public.food_expire_orders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE r record; n int := 0; v_pay int;
BEGIN
  IF NOT public.is_admin_or_service_role() THEN RETURN 0; END IF;
  SELECT COALESCE((value->>'payment_timeout_min')::int, 30) INTO v_pay
    FROM public.system_settings WHERE key = 'food_config';
  FOR r IN SELECT id, food_status FROM public.orders
            WHERE order_type = 'food' AND status IN ('pending', 'paid')
              AND ((food_status = 'received' AND food_accept_deadline < now())
                OR (food_status = 'awaiting_payment' AND created_at < now() - make_interval(mins => COALESCE(v_pay, 30))))
  LOOP
    IF public.fn_food_cancel(r.id,
         CASE WHEN r.food_status = 'received' THEN 'restaurant_timeout' ELSE 'payment_timeout' END, NULL) THEN
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'food-expire-orders';
SELECT cron.schedule('food-expire-orders', '* * * * *', 'SELECT public.food_expire_orders()');

-- 12. Droits d'exécution
REVOKE ALL ON FUNCTION public.food_place_order(uuid, jsonb, text, text, double precision, double precision, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.food_restaurant_respond(uuid, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.food_mark_ready(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.food_cancel_by_buyer(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.food_expire_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.food_place_order(uuid, jsonb, text, text, double precision, double precision, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.food_restaurant_respond(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.food_mark_ready(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.food_cancel_by_buyer(uuid) TO authenticated;
