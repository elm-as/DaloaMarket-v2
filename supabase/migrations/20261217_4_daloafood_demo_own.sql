-- DaloaFood : un admin peut commander dans ses restos de démonstration (pour tester le parcours).
-- Remplace seulement le contrôle « own_restaurant » de food_place_order.
DO $$
DECLARE v_def text;
BEGIN
  v_def := pg_get_functiondef('public.food_place_order(uuid,jsonb,text,text,double precision,double precision,text)'::regprocedure);
  v_def := replace(v_def,
    'IF v_resto.owner_id = v_buyer THEN',
    'IF v_resto.owner_id = v_buyer AND NOT (v_resto.is_demo AND public.is_admin_or_service_role()) THEN');
  EXECUTE v_def;
END $$;
REVOKE EXECUTE ON FUNCTION public.food_place_order(uuid, jsonb, text, text, double precision, double precision, text) FROM PUBLIC, anon, authenticated;
