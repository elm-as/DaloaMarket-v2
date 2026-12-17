-- Corrections red team du 16/12/2026
-- 1. Un utilisateur ne peut plus modifier lui-même ses crédits, compteurs d'annulation,
--    signalement de fraude ni ses IP (appel direct à l'API).
-- 2. get_auth_provider_for_email est limitée en nombre d'appels par IP.
-- 3. release_stale_accepted_assignments ne libère plus rien quand un simple utilisateur l'appelle.
--
-- Rien ne change pour les fonctions SECURITY DEFINER (cancel_order_buyer, buy_boost_with_credits,
-- free_boost_listing, add_listing_credits...), le backend (service_role), le cron et les admins.

-- ---------------------------------------------------------------------------
-- 1. Colonnes de users protégées contre la modification directe
-- ---------------------------------------------------------------------------
-- SECURITY INVOKER exprès : current_user vaut 'authenticated' pour un appel direct via l'API,
-- et 'postgres' quand la mise à jour vient d'une fonction SECURITY DEFINER.
CREATE OR REPLACE FUNCTION public.protect_users_counters()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR public.is_admin_or_service_role() THEN
    RETURN NEW;
  END IF;

  NEW.listing_credits           := OLD.listing_credits;
  NEW.pro_free_boost_used       := OLD.pro_free_boost_used;
  NEW.pro_source                := OLD.pro_source;
  NEW.cancellation_count        := OLD.cancellation_count;
  NEW.consecutive_cancellations := OLD.consecutive_cancellations;
  NEW.last_cancellation_at      := OLD.last_cancellation_at;
  NEW.seller_missed_pickups     := OLD.seller_missed_pickups;
  NEW.suspect                   := OLD.suspect;
  NEW.suspect_reason            := OLD.suspect_reason;
  NEW.suspect_at                := OLD.suspect_at;
  NEW.registration_ip           := OLD.registration_ip;
  NEW.last_ip                   := OLD.last_ip;

  -- Contestation de bannissement : seul le passage en 'pending' par un compte banni reste possible
  -- (secours de BannedPage si l'appel à submit_ban_appeal échoue).
  IF NOT (COALESCE(OLD.banned, false) AND NEW.ban_appeal_status = 'pending') THEN
    NEW.ban_appeal_status := OLD.ban_appeal_status;
    NEW.ban_appeal_reason := OLD.ban_appeal_reason;
    NEW.ban_appealed_at   := OLD.ban_appealed_at;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_users_counters() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS users_protect_counters_trigger ON public.users;
CREATE TRIGGER users_protect_counters_trigger
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.protect_users_counters();

-- ---------------------------------------------------------------------------
-- 2. Limite d'appels sur get_auth_provider_for_email
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auth_provider_lookups (
  id bigserial PRIMARY KEY,
  ip text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_provider_lookups_ip_created_idx
  ON public.auth_provider_lookups (ip, created_at);
ALTER TABLE public.auth_provider_lookups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auth_provider_lookups FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_auth_provider_for_email(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user record;
  v_has_password boolean;
  v_headers json;
  v_ip text;
  v_recent integer;
BEGIN
  BEGIN
    v_headers := NULLIF(current_setting('request.headers', true), '')::json;
    v_ip := trim(split_part(COALESCE(
      v_headers->>'x-forwarded-for', v_headers->>'cf-connecting-ip', v_headers->>'x-real-ip', ''
    ), ',', 1));
  EXCEPTION WHEN others THEN
    v_ip := '';
  END;
  v_ip := COALESCE(NULLIF(v_ip, ''), 'unknown');

  DELETE FROM public.auth_provider_lookups WHERE created_at < now() - interval '1 hour';

  SELECT count(*) INTO v_recent
    FROM public.auth_provider_lookups
   WHERE ip = v_ip AND created_at > now() - interval '10 minutes';

  -- Au-delà de 10 essais en 10 minutes, on ne révèle plus rien.
  -- Les apps traitent { exists: false } comme le cas normal (message d'erreur habituel).
  IF v_recent >= 10 THEN
    RETURN jsonb_build_object('exists', false);
  END IF;

  INSERT INTO public.auth_provider_lookups (ip) VALUES (v_ip);

  SELECT id, encrypted_password, raw_app_meta_data INTO v_user
    FROM auth.users WHERE lower(email) = lower(trim(p_email)) LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('exists', false);
  END IF;

  v_has_password := (v_user.encrypted_password IS NOT NULL AND v_user.encrypted_password != '');
  RETURN jsonb_build_object(
    'exists', true,
    'has_password', v_has_password,
    'provider', COALESCE(v_user.raw_app_meta_data->>'provider', 'email'),
    'providers', COALESCE(v_user.raw_app_meta_data->'providers', '["email"]'::jsonb)
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. release_stale_accepted_assignments réservée au cron, au backend et aux admins
-- ---------------------------------------------------------------------------
-- Le cron "release-stale-accepted-deliveries" (toutes les 15 min) continue de tout libérer.
-- Les apps livreur qui l'appellent reçoivent un succès avec 0 course libérée : pas d'erreur affichée.
CREATE OR REPLACE FUNCTION public.release_stale_accepted_assignments(p_timeout_minutes integer DEFAULT 210)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_cutoff        timestamptz := now() - make_interval(mins => GREATEST(60, COALESCE(p_timeout_minutes, 210)));
  v_released_ids  uuid[] := '{}';
  v_rec           record;
  v_group_id      uuid;
BEGIN
  IF NOT public.is_admin_or_service_role() THEN
    RETURN json_build_object('success', true, 'released_count', 0, 'released_ids', '[]'::jsonb);
  END IF;

  FOR v_rec IN
    SELECT *
      FROM public.delivery_assignments
     WHERE status = 'accepted'
       AND COALESCE(accepted_at, updated_at, created_at) <= v_cutoff
     FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.delivery_assignments
       SET status = 'awaiting_pickup',
           delivery_person_id = NULL,
           accepted_at = NULL,
           pickup_otp_attempts = 0,
           updated_at = now()
     WHERE id = v_rec.id
       AND status = 'accepted';

    IF FOUND THEN
      v_released_ids := v_released_ids || v_rec.id;

      v_group_id := NULLIF(to_jsonb(v_rec)->>'delivery_group_id', '')::uuid;
      IF v_group_id IS NOT NULL AND to_regclass('public.delivery_group_runs') IS NOT NULL THEN
        EXECUTE
          'UPDATE public.delivery_group_runs SET status = ''awaiting_pickup'', delivery_person_id = NULL, updated_at = now() WHERE id = $1 AND status = ''accepted'''
          USING v_group_id;
      END IF;
    END IF;
  END LOOP;

  RETURN json_build_object(
    'success', true,
    'released_count', COALESCE(array_length(v_released_ids, 1), 0),
    'released_ids', to_jsonb(v_released_ids)
  );
END;
$function$;
