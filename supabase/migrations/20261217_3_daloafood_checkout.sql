-- DaloaFood : commande fiable.
-- 1. Restos de démonstration (cachés en production côté app, non commandables).
-- 2. Numéro du gérant et position du resto non lisibles publiquement.
-- 3. Numéro du client sur la commande, limite de commandes en cours.

ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS contact_phone text;

-- 2. Lecture par colonnes : le public ne voit pas whatsapp_phone, lat, lng, owner_id.
REVOKE SELECT ON public.restaurants FROM anon, authenticated;
GRANT SELECT (id, name, slug, description, cuisine, photo_url, cover_url, district, address,
  opening_hours, is_open, prep_minutes, min_order, status, rating, rating_count, is_demo, created_at, updated_at)
  ON public.restaurants TO anon, authenticated;

-- Le gérant lit sa fiche complète par cette fonction.
CREATE OR REPLACE FUNCTION public.food_my_restaurant()
RETURNS SETOF public.restaurants LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT * FROM public.restaurants WHERE owner_id = auth.uid() ORDER BY created_at LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.food_my_restaurant() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.food_my_restaurant() TO authenticated;

-- 3. Point d'entrée des commandes client : vérifie puis appelle food_place_order.
CREATE OR REPLACE FUNCTION public.food_checkout(
  p_restaurant_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_delivery_address text,
  p_delivery_lat double precision,
  p_delivery_lng double precision,
  p_phone text,
  p_note text DEFAULT NULL
) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_buyer uuid := auth.uid();
  v_phone text := regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g');
  v_active int;
  v_res json;
BEGIN
  IF v_buyer IS NULL THEN RETURN json_build_object('success', false, 'reason', 'unauthenticated'); END IF;
  IF v_phone LIKE '225%' AND length(v_phone) = 13 THEN v_phone := substr(v_phone, 4); END IF;
  IF length(v_phone) <> 10 THEN RETURN json_build_object('success', false, 'reason', 'invalid_phone'); END IF;

  IF EXISTS (SELECT 1 FROM public.restaurants WHERE id = p_restaurant_id AND is_demo)
     AND NOT public.is_admin_or_service_role() THEN
    RETURN json_build_object('success', false, 'reason', 'demo_restaurant');
  END IF;

  SELECT count(*) INTO v_active FROM public.orders
   WHERE buyer_id = v_buyer AND order_type = 'food'
     AND food_status IN ('awaiting_payment', 'received', 'accepted', 'ready', 'picked_up');
  IF v_active >= 3 THEN RETURN json_build_object('success', false, 'reason', 'too_many_active'); END IF;

  v_res := public.food_place_order(p_restaurant_id, p_items, p_payment_method, p_delivery_address,
                                   p_delivery_lat, p_delivery_lng, p_note);
  IF (v_res->>'success')::boolean THEN
    UPDATE public.orders SET contact_phone = v_phone WHERE id = (v_res->>'order_id')::uuid;
    UPDATE public.users SET phone = v_phone WHERE id = v_buyer AND (phone IS NULL OR phone = '');
  END IF;
  RETURN v_res;
END $$;
REVOKE ALL ON FUNCTION public.food_checkout(uuid, jsonb, text, text, double precision, double precision, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.food_checkout(uuid, jsonb, text, text, double precision, double precision, text, text) TO authenticated;

-- L'ancienne entrée n'est plus appelable directement par les clients (elle contournerait la limite).
REVOKE EXECUTE ON FUNCTION public.food_place_order(uuid, jsonb, text, text, double precision, double precision, text) FROM PUBLIC, anon, authenticated;
