-- Boutons « Appeler » du suivi : le client obtient le numéro du resto et du livreur
-- de SA commande, seulement tant qu'elle est en cours (et 2 h après la livraison pour le resto).
CREATE OR REPLACE FUNCTION public.food_order_contacts(p_order_id uuid)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_o record; v_resto text; v_dname text; v_dphone text;
BEGIN
  SELECT o.*, r.whatsapp_phone AS resto_phone INTO v_o
    FROM public.orders o JOIN public.restaurants r ON r.id = o.restaurant_id
   WHERE o.id = p_order_id AND o.order_type = 'food';
  IF NOT FOUND OR v_o.buyer_id IS DISTINCT FROM auth.uid() THEN RETURN json_build_object('success', false); END IF;

  IF v_o.food_status IN ('received', 'accepted', 'ready', 'picked_up')
     OR (v_o.food_status = 'delivered' AND v_o.updated_at > now() - interval '2 hours') THEN
    v_resto := v_o.resto_phone;
  END IF;

  IF v_o.food_status IN ('ready', 'picked_up') THEN
    SELECT dp.name, dp.phone INTO v_dname, v_dphone
      FROM public.delivery_assignments da JOIN public.delivery_persons dp ON dp.id = da.delivery_person_id
     WHERE da.order_id = p_order_id
     ORDER BY da.created_at DESC LIMIT 1;
  END IF;

  RETURN json_build_object('success', true, 'resto_phone', v_resto, 'driver_name', v_dname, 'driver_phone', v_dphone);
END $$;
REVOKE EXECUTE ON FUNCTION public.food_order_contacts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.food_order_contacts(uuid) TO authenticated;
