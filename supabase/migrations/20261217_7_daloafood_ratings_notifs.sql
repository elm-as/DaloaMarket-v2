-- DaloaFood : note après livraison et notifications de l'app DaloaFood.

-- 1. Notes ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.food_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  tags text[] NOT NULL DEFAULT '{}',
  comment text CHECK (comment IS NULL OR length(comment) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS food_ratings_restaurant_idx ON public.food_ratings (restaurant_id, created_at DESC);
ALTER TABLE public.food_ratings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS food_ratings_select ON public.food_ratings;
CREATE POLICY food_ratings_select ON public.food_ratings FOR SELECT TO authenticated USING (
  buyer_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_id AND r.owner_id = auth.uid())
  OR public.is_admin_or_service_role()
);
REVOKE INSERT, UPDATE, DELETE ON public.food_ratings FROM anon, authenticated;
GRANT SELECT ON public.food_ratings TO authenticated;

-- Le client note une fois, après livraison. La moyenne du resto est recalculée.
CREATE OR REPLACE FUNCTION public.food_rate_order(p_order_id uuid, p_stars int, p_tags text[] DEFAULT '{}', p_comment text DEFAULT NULL)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_order record; v_avg numeric; v_n int;
BEGIN
  IF auth.uid() IS NULL THEN RETURN json_build_object('success', false, 'reason', 'not_authenticated'); END IF;
  IF p_stars IS NULL OR p_stars < 1 OR p_stars > 5 THEN RETURN json_build_object('success', false, 'reason', 'invalid_stars'); END IF;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND order_type = 'food';
  IF NOT FOUND OR v_order.buyer_id <> auth.uid() THEN RETURN json_build_object('success', false, 'reason', 'order_not_found'); END IF;
  IF v_order.food_status <> 'delivered' THEN RETURN json_build_object('success', false, 'reason', 'not_delivered'); END IF;
  IF EXISTS (SELECT 1 FROM public.food_ratings WHERE order_id = p_order_id) THEN
    RETURN json_build_object('success', false, 'reason', 'already_rated');
  END IF;

  INSERT INTO public.food_ratings (order_id, restaurant_id, buyer_id, stars, tags, comment)
  VALUES (p_order_id, v_order.restaurant_id, auth.uid(), p_stars,
          COALESCE((SELECT array_agg(left(t, 40)) FROM unnest(p_tags[1:6]) t), '{}'),
          NULLIF(left(trim(COALESCE(p_comment, '')), 300), ''));

  SELECT round(avg(stars)::numeric, 1), count(*) INTO v_avg, v_n FROM public.food_ratings WHERE restaurant_id = v_order.restaurant_id;
  UPDATE public.restaurants SET rating = v_avg, rating_count = v_n WHERE id = v_order.restaurant_id;
  RETURN json_build_object('success', true, 'rating', v_avg, 'rating_count', v_n);
END $$;
REVOKE EXECUTE ON FUNCTION public.food_rate_order(uuid, int, text[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.food_rate_order(uuid, int, text[], text) TO authenticated;

-- 2. Notifications ------------------------------------------------------------
-- Notification dans l'app + push vers les téléphones où DaloaFood est installée (app_type = 'food').
CREATE OR REPLACE FUNCTION public.fn_food_notify(p_user uuid, p_title text, p_body text, p_url text, p_data jsonb DEFAULT '{}')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_tokens text[];
BEGIN
  IF p_user IS NULL THEN RETURN; END IF;
  INSERT INTO public.user_notifications (user_id, kind, title, body, url, data)
  VALUES (p_user, 'food', p_title, p_body, p_url, COALESCE(p_data, '{}'::jsonb) || jsonb_build_object('app', 'food'));
  SELECT array_agg(DISTINCT expo_push_token) INTO v_tokens
    FROM public.push_subscriptions
   WHERE user_id = p_user AND is_active AND app_type = 'food' AND expo_push_token IS NOT NULL;
  IF v_tokens IS NOT NULL THEN
    PERFORM public.fn_push_expo(v_tokens, p_title, COALESCE(p_body, ''), COALESCE(p_data, '{}'::jsonb) || jsonb_build_object('url', p_url));
  END IF;
EXCEPTION WHEN others THEN
  RAISE WARNING 'fn_food_notify: %', sqlerrm;
END $$;
REVOKE EXECUTE ON FUNCTION public.fn_food_notify(uuid, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;

-- Une notification par étape, à partir du journal des commandes.
CREATE OR REPLACE FUNCTION public.fn_food_event_notify()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_o record; v_r record; v_url text; v_data jsonb; v_items text;
BEGIN
  SELECT * INTO v_o FROM public.orders WHERE id = NEW.order_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT id, name, owner_id INTO v_r FROM public.restaurants WHERE id = v_o.restaurant_id;
  v_url := '/commande/' || NEW.order_id;
  v_data := jsonb_build_object('order_id', NEW.order_id);

  IF NEW.status = 'received' THEN
    -- Le gérant : nouvelle commande (en plus de WhatsApp et de la sonnerie).
    SELECT string_agg(quantity || '× ' || name, ', ') INTO v_items FROM public.food_order_items WHERE order_id = NEW.order_id;
    PERFORM public.fn_food_notify(v_r.owner_id, 'Nouvelle commande', COALESCE(v_items, 'Une commande attend'), '/resto', v_data);
  ELSIF NEW.status = 'accepted' THEN
    PERFORM public.fn_food_notify(v_o.buyer_id, v_r.name || ' prépare ta commande', 'Un livreur la récupère dès qu''elle est prête.', v_url, v_data);
  ELSIF NEW.status = 'ready' THEN
    PERFORM public.fn_food_notify(v_o.buyer_id, 'Ton repas est prêt', 'Le livreur passe le chercher.', v_url, v_data);
  ELSIF NEW.status = 'picked_up' THEN
    PERFORM public.fn_food_notify(v_o.buyer_id, 'Le livreur arrive', 'Garde ton téléphone à portée de main.', v_url, v_data);
  ELSIF NEW.status = 'delivered' THEN
    PERFORM public.fn_food_notify(v_o.buyer_id, 'Bon appétit !', 'Ça t''a plu ? Note ' || v_r.name || ' en 2 secondes.', '/noter/' || NEW.order_id, v_data);
  ELSIF NEW.status = 'cancelled' THEN
    PERFORM public.fn_food_notify(v_o.buyer_id, 'Commande annulée',
      CASE NEW.note
        WHEN 'restaurant_rejected' THEN v_r.name || ' ne peut pas la préparer.'
        WHEN 'restaurant_timeout' THEN v_r.name || ' n''a pas répondu à temps.'
        WHEN 'payment_timeout' THEN 'Le paiement n''a pas été reçu.'
        ELSE 'Ta commande est annulée.' END
      || CASE WHEN v_o.payment_method = 'online' AND COALESCE(NEW.note, '') <> 'payment_timeout' THEN ' Tu es remboursé.' ELSE '' END,
      v_url, v_data);
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS food_order_events_notify ON public.food_order_events;
CREATE TRIGGER food_order_events_notify AFTER INSERT ON public.food_order_events
  FOR EACH ROW EXECUTE FUNCTION public.fn_food_event_notify();

-- Les anciennes notifications repas poussaient vers l'app DaloaMarket : on garde la trace
-- dans la liste, sans push (le push part maintenant vers DaloaFood).
DO $$
DECLARE f text; v_def text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.fn_food_order_status_sync()',
    'public.fn_food_cancel(uuid,text,uuid)',
    'public.food_confirm_payment(uuid)'
  ] LOOP
    v_def := pg_get_functiondef(f::regprocedure);
    v_def := regexp_replace(v_def, '(jsonb_build_object\(''order_id'', [a-z_.]+\)), true\)', '\1, false)', 'gi');
    EXECUTE v_def;
  END LOOP;
END $$;
