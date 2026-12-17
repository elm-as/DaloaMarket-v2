-- DaloaFood : horaires d'ouverture avec ouverture et fermeture automatiques.
-- opening_hours = {"auto": true, "days": {"0": [["08:00","22:00"]], ..., "6": [...]}}
-- 0 = dimanche (comme extract(dow)). Une plage qui finit avant de commencer passe minuit.
-- Côte d'Ivoire = UTC, pas d'heure d'été.

ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS hours_state boolean;

CREATE OR REPLACE FUNCTION public.food_hours_open_now(p_hours jsonb, p_at timestamptz DEFAULT now())
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
DECLARE
  v_local timestamp := p_at AT TIME ZONE 'Africa/Abidjan';
  v_dow int := extract(dow FROM v_local)::int;
  v_prev int := (v_dow + 6) % 7;
  v_t time := v_local::time;
  r jsonb; o time; c time;
BEGIN
  -- Plages du jour
  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p_hours->'days'->(v_dow::text), '[]'::jsonb)) LOOP
    o := (r->>0)::time; c := (r->>1)::time;
    IF (o < c AND v_t >= o AND v_t < c) OR (o >= c AND v_t >= o) THEN RETURN true; END IF;
  END LOOP;
  -- Plage de la veille qui passe minuit
  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p_hours->'days'->(v_prev::text), '[]'::jsonb)) LOOP
    o := (r->>0)::time; c := (r->>1)::time;
    IF o >= c AND v_t < c THEN RETURN true; END IF;
  END LOOP;
  RETURN false;
EXCEPTION WHEN others THEN
  RETURN false;
END $$;

-- Ouvre ou ferme seulement quand l'horaire change d'état : si le gérant ferme à la main
-- pendant ses heures (rupture, imprévu), on ne le rouvre pas avant la prochaine plage.
CREATE OR REPLACE FUNCTION public.food_hours_tick()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE r record; v_now boolean;
BEGIN
  FOR r IN SELECT id, opening_hours, hours_state FROM public.restaurants
            WHERE status = 'active' AND COALESCE((opening_hours->>'auto')::boolean, false) LOOP
    v_now := public.food_hours_open_now(r.opening_hours);
    IF r.hours_state IS DISTINCT FROM v_now THEN
      UPDATE public.restaurants SET is_open = v_now, hours_state = v_now WHERE id = r.id;
    END IF;
  END LOOP;
END $$;

REVOKE EXECUTE ON FUNCTION public.food_hours_tick() FROM PUBLIC, anon, authenticated;

-- Quand le gérant change ses horaires, on recalcule au prochain passage.
CREATE OR REPLACE FUNCTION public.fn_food_hours_reset()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.opening_hours IS DISTINCT FROM OLD.opening_hours THEN NEW.hours_state := NULL; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS restaurants_hours_reset ON public.restaurants;
CREATE TRIGGER restaurants_hours_reset BEFORE UPDATE OF opening_hours ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.fn_food_hours_reset();

SELECT cron.unschedule('food-hours-tick') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'food-hours-tick');
SELECT cron.schedule('food-hours-tick', '* * * * *', 'SELECT public.food_hours_tick()');
