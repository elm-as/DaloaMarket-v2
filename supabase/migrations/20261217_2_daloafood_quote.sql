-- DaloaFood : devis de livraison avant commande (même sans compte).
-- Même calcul que food_place_order : distance × road_factor, puis fn_delivery_fee.
CREATE OR REPLACE FUNCTION public.food_quote(
  p_restaurant_id uuid,
  p_lat double precision,
  p_lng double precision
) RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_cfg jsonb; v_r record; v_km numeric;
BEGIN
  SELECT value INTO v_cfg FROM public.system_settings WHERE key = 'food_config';
  v_cfg := COALESCE(v_cfg, '{}'::jsonb);
  SELECT lat, lng, status, is_open, min_order, prep_minutes INTO v_r FROM public.restaurants WHERE id = p_restaurant_id;
  IF NOT FOUND OR v_r.status <> 'active' OR v_r.lat IS NULL THEN
    RETURN json_build_object('success', false, 'reason', 'restaurant_unavailable');
  END IF;
  IF p_lat IS NULL OR p_lng IS NULL THEN
    RETURN json_build_object('success', false, 'reason', 'missing_location');
  END IF;
  v_km := earth_distance(ll_to_earth(v_r.lat, v_r.lng), ll_to_earth(p_lat, p_lng)) / 1000.0
          * COALESCE((v_cfg->>'road_factor')::numeric, 1.3);
  IF v_km > COALESCE((v_cfg->>'max_km')::numeric, 15) THEN
    RETURN json_build_object('success', false, 'reason', 'too_far');
  END IF;
  v_km := round(GREATEST(v_km, 0.5), 2);
  RETURN json_build_object('success', true, 'distance_km', v_km,
    'delivery_fee', public.fn_delivery_fee(v_km),
    'service_fee', COALESCE((v_cfg->>'service_fee')::int, 0),
    'min_order', v_r.min_order, 'prep_minutes', v_r.prep_minutes, 'is_open', v_r.is_open);
END $$;
GRANT EXECUTE ON FUNCTION public.food_quote(uuid, double precision, double precision) TO anon, authenticated;
