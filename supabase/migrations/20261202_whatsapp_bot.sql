-- ============================================================================
-- Migration : 20261202_whatsapp_bot.sql
-- Tables d'état et d'idempotence pour le bot WhatsApp Cloud API DaloaMarket,
-- et RPC dédiée service_role pour créer une commande COD depuis WhatsApp.
-- ============================================================================

-- 1. Sessions conversationnelles (machine à états guidée)
CREATE TABLE IF NOT EXISTS public.whatsapp_sessions (
  phone       text PRIMARY KEY,
  user_id     uuid REFERENCES public.users(id) ON DELETE SET NULL,
  state       text NOT NULL DEFAULT 'menu',
  draft       jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL DEFAULT (now() + interval '30 minutes')
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_expires_at
  ON public.whatsapp_sessions (expires_at);

ALTER TABLE public.whatsapp_sessions ENABLE ROW LEVEL SECURITY;

-- 2. Journal d'idempotence des messages webhooks Meta (évite les doublons)
CREATE TABLE IF NOT EXISTS public.whatsapp_processed_messages (
  wa_message_id text PRIMARY KEY,
  phone         text NOT NULL,
  received_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_processed_messages_received_at
  ON public.whatsapp_processed_messages (received_at);

ALTER TABLE public.whatsapp_processed_messages ENABLE ROW LEVEL SECURITY;

-- 3. RPC dédiée service_role pour créer une commande COD depuis le bot WhatsApp
--    (create_cod_order standard lit auth.uid(), qui est NULL en service_role).
CREATE OR REPLACE FUNCTION public.whatsapp_create_cod_order(
  p_buyer_id          uuid,
  p_listing_id        uuid,
  p_quantity          integer,
  p_delivery_mode     text,
  p_payment_method    text,
  p_delivery_address  text,
  p_delivery_district text DEFAULT NULL,
  p_delivery_lat      double precision DEFAULT NULL,
  p_delivery_lng      double precision DEFAULT NULL,
  p_variant_id        text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_buyer          record;
  v_listing        record;
  v_variant        jsonb := NULL;
  v_variant_label  text := NULL;
  v_unit_price     integer;
  v_avail_stock    integer;
  v_is_digital     boolean;
  v_is_pickup      boolean;
  v_mode_stored    text;
  v_fee_override   numeric;
  v_allow_cod      boolean := true;
  v_allow_pickup   boolean := true;
  v_is_pro         boolean := false;
  v_bp             record;
  v_quote          record;
  v_seller_rate    numeric;
  v_seller_fee     integer;
  v_product_amount integer;
  v_total          integer;
  v_order_id       uuid;
  v_qty            integer;
BEGIN
  IF p_buyer_id IS NULL OR p_listing_id IS NULL THEN
    RETURN json_build_object('success', false, 'reason', 'invalid_params');
  END IF;

  v_qty := GREATEST(1, COALESCE(p_quantity, 1));

  IF p_payment_method NOT IN ('cod', 'cash_at_shop', 'cash') THEN
    RETURN json_build_object('success', false, 'reason', 'unsupported_payment_method');
  END IF;

  SELECT id, banned, cod_blocked_until
    INTO v_buyer
    FROM public.users
   WHERE id = p_buyer_id AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'reason', 'buyer_not_found');
  END IF;
  IF COALESCE(v_buyer.banned, false) THEN
    RETURN json_build_object('success', false, 'reason', 'buyer_banned');
  END IF;
  IF p_payment_method = 'cod' AND v_buyer.cod_blocked_until IS NOT NULL AND v_buyer.cod_blocked_until > now() THEN
    RETURN json_build_object(
      'success', false,
      'reason', 'cod_blocked',
      'message', 'Le paiement à la livraison est temporairement indisponible sur ce compte. Veuillez régler par Mobile Money sécurisé.'
    );
  END IF;

  SELECT * INTO v_listing
    FROM public.listings
   WHERE id = p_listing_id
   FOR UPDATE;

  IF NOT FOUND OR v_listing.status <> 'active' THEN
    RETURN json_build_object('success', false, 'reason', 'listing_unavailable');
  END IF;
  IF v_listing.user_id = p_buyer_id THEN
    RETURN json_build_object('success', false, 'reason', 'self_order_forbidden');
  END IF;

  IF p_variant_id IS NOT NULL AND jsonb_typeof(COALESCE(v_listing.variants, '[]'::jsonb)) = 'array' THEN
    SELECT elem INTO v_variant
      FROM jsonb_array_elements(v_listing.variants) AS elem
     WHERE elem->>'id' = p_variant_id
     LIMIT 1;
    IF v_variant IS NULL OR COALESCE((v_variant->>'active')::boolean, true) = false THEN
      RETURN json_build_object('success', false, 'reason', 'invalid_variant');
    END IF;
    v_variant_label := v_variant->>'label';
    v_unit_price := COALESCE((v_variant->>'price')::numeric, v_listing.price)::integer;
    v_avail_stock := COALESCE(NULLIF(v_variant->>'stock', '')::integer, 0);
  ELSE
    v_unit_price := v_listing.price::integer;
    v_avail_stock := COALESCE(v_listing.stock, 0);
  END IF;

  IF v_avail_stock < v_qty THEN
    RETURN json_build_object('success', false, 'reason', 'out_of_stock');
  END IF;

  v_is_digital := COALESCE(v_listing.category, '') = 'digital';
  v_is_pickup := v_is_digital OR p_delivery_mode IN ('pickup', 'pickup_point');
  v_mode_stored := CASE WHEN v_is_pickup THEN 'pickup_point' ELSE 'delivery' END;

  SELECT (value->>'seller_fee_override')::numeric,
         COALESCE((value->>'allow_cod_for_all')::boolean, true),
         COALESCE((value->>'allow_pickup_for_all')::boolean, true)
    INTO v_fee_override, v_allow_cod, v_allow_pickup
    FROM public.system_settings WHERE key = 'phase_config';

  SELECT (pro_until IS NOT NULL AND pro_until > now())
    INTO v_is_pro
    FROM public.users WHERE id = v_listing.user_id;

  IF NOT v_is_digital AND NOT COALESCE(v_is_pro, false) THEN
    IF v_is_pickup AND NOT COALESCE(v_allow_pickup, true) THEN
      RETURN json_build_object('success', false, 'reason', 'pickup_not_allowed');
    END IF;
    IF NOT v_is_pickup AND p_payment_method = 'cod' AND NOT COALESCE(v_allow_cod, true) THEN
      RETURN json_build_object('success', false, 'reason', 'cod_not_allowed');
    END IF;
  END IF;

  PERFORM set_config('daloa.skip_stock_trigger', '1', true);

  SELECT * INTO v_bp FROM public.fn_daloa_point(p_delivery_lat, p_delivery_lng, p_delivery_district);
  SELECT q.distance_km,
         CASE WHEN v_is_digital THEN 0 ELSE q.delivery_fee END AS delivery_fee
    INTO v_quote
    FROM public.fn_delivery_quote(
      v_listing.user_id, v_bp.latitude, v_bp.longitude, p_delivery_district,
      NULL, v_is_pickup
    ) q;

  v_product_amount := v_unit_price * v_qty;
  v_seller_rate := COALESCE(v_fee_override, CASE WHEN v_is_pro THEN 0.025 ELSE 0.035 END);
  v_seller_fee := round(v_product_amount * v_seller_rate);
  v_total := v_product_amount + v_quote.delivery_fee;

  INSERT INTO public.orders (
    buyer_id, seller_id, listing_id, variant_id, variant_label, unit_price,
    quantity, product_amount, delivery_fee, platform_commission, reserve_fee,
    total_amount, status, delivery_mode, payment_method,
    delivery_address, delivery_lat, delivery_lng, distance_km
  ) VALUES (
    p_buyer_id, v_listing.user_id, v_listing.id, p_variant_id,
    v_variant_label, v_unit_price,
    v_qty, v_product_amount, v_quote.delivery_fee, v_seller_fee, 0,
    v_total, 'pending', v_mode_stored, p_payment_method,
    COALESCE(NULLIF(p_delivery_address, ''), 'Daloa'),
    CASE WHEN v_is_pickup THEN NULL ELSE v_bp.latitude END,
    CASE WHEN v_is_pickup THEN NULL ELSE v_bp.longitude END,
    v_quote.distance_km
  ) RETURNING id INTO v_order_id;

  INSERT INTO public.order_items (
    order_id, listing_id, variant_id, variant_label, unit_price, quantity, product_amount
  ) VALUES (
    v_order_id, v_listing.id,
    CASE WHEN p_variant_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN p_variant_id::uuid ELSE NULL END,
    v_variant_label, v_unit_price, v_qty, v_product_amount
  );

  UPDATE public.listings l
     SET stock = GREATEST(0, COALESCE(l.stock, 0) - v_qty),
         status = CASE WHEN GREATEST(0, COALESCE(l.stock, 0) - v_qty) = 0 THEN 'sold' ELSE l.status END,
         variants = CASE WHEN p_variant_id IS NULL THEN l.variants ELSE COALESCE((
           SELECT jsonb_agg(CASE WHEN item->>'id' = p_variant_id THEN
             jsonb_set(item, '{stock}', to_jsonb(GREATEST(0, COALESCE(NULLIF(item->>'stock', '')::integer, 0) - v_qty)), true)
           ELSE item END ORDER BY ord)
           FROM jsonb_array_elements(COALESCE(l.variants, '[]'::jsonb)) WITH ORDINALITY AS elements(item, ord)
         ), '[]'::jsonb) END
   WHERE l.id = v_listing.id;

  INSERT INTO public.delivery_assignments (
    order_id, seller_id, is_private, status,
    pickup_confirmed_by_seller, pickup_location, dropoff_location,
    delivery_price, pickup_otp, delivery_otp
  ) VALUES (
    v_order_id, v_listing.user_id, true, 'pending_seller_confirmation',
    v_is_pickup, 'Boutique du vendeur', COALESCE(NULLIF(p_delivery_address, ''), 'Retrait en boutique'),
    v_quote.delivery_fee,
    lpad((floor(random() * 1000000))::integer::text, 6, '0'),
    lpad((floor(random() * 1000000))::integer::text, 6, '0')
  );

  RETURN json_build_object(
    'success', true,
    'order_id', v_order_id,
    'total_amount', v_total,
    'delivery_fee', v_quote.delivery_fee
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.whatsapp_create_cod_order(uuid, uuid, integer, text, text, text, text, double precision, double precision, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.whatsapp_create_cod_order(uuid, uuid, integer, text, text, text, text, double precision, double precision, text) TO service_role;

-- 4. Recherche des comptes par numéro (format local ivoirien à 10 chiffres).
--    Les numéros en base sont saisis à la main : 07XXXXXXXX, +22507XXXXXXXX, etc.
CREATE OR REPLACE FUNCTION public.whatsapp_find_users_by_phone(p_local text)
RETURNS TABLE (id uuid, email text, full_name text, banned boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
  SELECT u.id, u.email, u.full_name, u.banned
    FROM public.users u
   WHERE u.deleted_at IS NULL
     AND length(p_local) = 10
     AND right(regexp_replace(COALESCE(u.phone, ''), '\D', '', 'g'), 10) = p_local
   ORDER BY u.created_at
   LIMIT 5;
$fn$;

REVOKE ALL ON FUNCTION public.whatsapp_find_users_by_phone(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.whatsapp_find_users_by_phone(text) TO service_role;

-- 5. Ajout atomique d'une photo au brouillon : plusieurs images envoyées d'un
--    coup arrivent en webhooks parallèles, un read-modify-write en perdrait.
CREATE OR REPLACE FUNCTION public.whatsapp_append_photo(p_phone text, p_url text, p_max integer DEFAULT 5)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.whatsapp_sessions
     SET draft = jsonb_set(draft, '{photos}', COALESCE(draft->'photos', '[]'::jsonb) || to_jsonb(p_url), true),
         updated_at = now(),
         expires_at = now() + interval '30 minutes'
   WHERE phone = p_phone
     AND state = 'sell_photos'
     AND jsonb_array_length(COALESCE(draft->'photos', '[]'::jsonb)) < p_max
  RETURNING jsonb_array_length(draft->'photos') INTO v_count;
  RETURN COALESCE(v_count, -1);
END;
$fn$;

REVOKE ALL ON FUNCTION public.whatsapp_append_photo(text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.whatsapp_append_photo(text, text, integer) TO service_role;
