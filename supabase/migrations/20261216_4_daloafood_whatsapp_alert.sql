-- DaloaFood : alerte WhatsApp au resto (Accepter / Refuser / C'est prêt).
-- La base appelle le bot (whatsapp-webhook) avec un secret partagé rangé dans
-- app_config ; le bot lit le même secret avec la clé service.

INSERT INTO public.app_config (key, value)
VALUES
  ('food_alert_url', 'https://wjanjnoxzizxxhtbwyqd.supabase.co/functions/v1/whatsapp-webhook'),
  ('food_alert_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
ON CONFLICT (key) DO NOTHING;

-- 1. Logique commune (appelée par l'app avec auth.uid(), et par WhatsApp)
CREATE OR REPLACE FUNCTION public.fn_food_respond(p_order_id uuid, p_owner uuid, p_accept boolean)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_o record;
BEGIN
  SELECT o.* INTO v_o FROM public.orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id
   WHERE o.id = p_order_id AND o.order_type = 'food' AND r.owner_id = p_owner
   FOR UPDATE OF o;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'reason', 'order_not_found'); END IF;
  IF v_o.food_status <> 'received' THEN
    RETURN json_build_object('success', false, 'reason', 'invalid_status', 'food_status', v_o.food_status);
  END IF;

  IF NOT p_accept THEN
    PERFORM public.fn_food_cancel(p_order_id, 'restaurant_rejected', p_owner);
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
  INSERT INTO public.food_order_events (order_id, status, actor) VALUES (p_order_id, 'accepted', p_owner);
  PERFORM public.fn_notify_user(v_o.buyer_id, 'order', 'Commande acceptée',
    'Le restaurant prépare votre repas.', '/food/commande/' || p_order_id,
    jsonb_build_object('order_id', p_order_id), true);
  RETURN json_build_object('success', true, 'food_status', 'accepted');
END $$;
REVOKE ALL ON FUNCTION public.fn_food_respond(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fn_food_ready(p_order_id uuid, p_owner uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_o record;
BEGIN
  SELECT o.* INTO v_o FROM public.orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id
   WHERE o.id = p_order_id AND o.order_type = 'food' AND r.owner_id = p_owner
   FOR UPDATE OF o;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'reason', 'order_not_found'); END IF;
  IF v_o.food_status <> 'accepted' THEN
    RETURN json_build_object('success', false, 'reason', 'invalid_status', 'food_status', v_o.food_status);
  END IF;
  UPDATE public.orders SET food_status = 'ready', updated_at = now() WHERE id = p_order_id;
  INSERT INTO public.food_order_events (order_id, status, actor) VALUES (p_order_id, 'ready', p_owner);
  RETURN json_build_object('success', true, 'food_status', 'ready');
END $$;
REVOKE ALL ON FUNCTION public.fn_food_ready(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.food_restaurant_respond(p_order_id uuid, p_accept boolean, p_reason text DEFAULT NULL)
RETURNS json LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT public.fn_food_respond(p_order_id, auth.uid(), p_accept);
$$;

CREATE OR REPLACE FUNCTION public.food_mark_ready(p_order_id uuid)
RETURNS json LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT public.fn_food_ready(p_order_id, auth.uid());
$$;

-- 2. Action depuis WhatsApp : le numéro qui répond doit être celui du resto.
CREATE OR REPLACE FUNCTION public.food_wa_action(p_order_id uuid, p_action text, p_wa_phone text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_r record; v_res json; v_code text;
BEGIN
  IF NOT public.is_admin_or_service_role() THEN
    RETURN json_build_object('success', false, 'reason', 'forbidden');
  END IF;
  SELECT r.* INTO v_r FROM public.orders o JOIN public.restaurants r ON r.id = o.restaurant_id
   WHERE o.id = p_order_id AND o.order_type = 'food';
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'reason', 'order_not_found'); END IF;
  IF right(regexp_replace(COALESCE(v_r.whatsapp_phone, ''), '\D', '', 'g'), 8)
     <> right(regexp_replace(COALESCE(p_wa_phone, ''), '\D', '', 'g'), 8)
     OR length(regexp_replace(COALESCE(p_wa_phone, ''), '\D', '', 'g')) < 8 THEN
    RETURN json_build_object('success', false, 'reason', 'wrong_phone');
  END IF;

  v_res := CASE p_action
    WHEN 'accept' THEN public.fn_food_respond(p_order_id, v_r.owner_id, true)
    WHEN 'reject' THEN public.fn_food_respond(p_order_id, v_r.owner_id, false)
    WHEN 'ready' THEN public.fn_food_ready(p_order_id, v_r.owner_id)
    ELSE json_build_object('success', false, 'reason', 'unknown_action') END;

  IF p_action = 'ready' AND (v_res->>'success')::boolean THEN
    SELECT pickup_otp INTO v_code FROM public.delivery_assignments WHERE order_id = p_order_id;
    v_res := (v_res::jsonb || jsonb_build_object('pickup_otp', v_code))::json;
  END IF;
  RETURN v_res;
END $$;
REVOKE ALL ON FUNCTION public.food_wa_action(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.food_wa_action(uuid, text, text) TO service_role;

-- 3. L'alerte : notification dans l'app + appel du bot WhatsApp.
CREATE OR REPLACE FUNCTION public.fn_food_notify_restaurant(p_order_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_o record; v_n int; v_url text; v_secret text;
BEGIN
  SELECT o.*, r.name AS resto_name INTO v_o FROM public.orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id WHERE o.id = p_order_id;
  SELECT COALESCE(SUM(quantity), 0) INTO v_n FROM public.food_order_items WHERE order_id = p_order_id;
  PERFORM public.fn_notify_user(v_o.seller_id, 'order', 'Nouvelle commande : ' || v_n || ' plat(s)',
    public.fn_fcfa(v_o.product_amount) || ' · à accepter vite', '/resto/commandes',
    jsonb_build_object('order_id', p_order_id, 'food', true), true);

  SELECT value INTO v_url FROM public.app_config WHERE key = 'food_alert_url';
  SELECT value INTO v_secret FROM public.app_config WHERE key = 'food_alert_secret';
  IF v_url IS NOT NULL AND v_secret IS NOT NULL THEN
    PERFORM net.http_post(
      url := v_url,
      body := jsonb_build_object('food_alert', p_order_id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-food-alert', v_secret)
    );
  END IF;
EXCEPTION WHEN others THEN
  RAISE WARNING 'fn_food_notify_restaurant: %', sqlerrm;
END $$;
REVOKE ALL ON FUNCTION public.fn_food_notify_restaurant(uuid) FROM PUBLIC, anon, authenticated;
