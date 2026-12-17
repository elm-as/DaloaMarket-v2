-- Annulation par le resto (refus ou pas de réponse) : la notification ouvre « Autres restos ».
DO $$
DECLARE v_def text;
BEGIN
  v_def := pg_get_functiondef('public.fn_food_event_notify()'::regprocedure);
  v_def := replace(v_def,
    'v_url, v_data);
  END IF;
  RETURN NULL;',
    'CASE WHEN NEW.note IN (''restaurant_rejected'', ''restaurant_timeout'') THEN ''/autres/'' || NEW.order_id ELSE v_url END, v_data);
  END IF;
  RETURN NULL;');
  EXECUTE v_def;
END $$;
