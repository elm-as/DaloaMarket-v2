-- Sécurité : vues publiques en lecture seule et données privées des livreurs.
--
-- 1. delivery_persons_directory et users_private sont des vues « definer » :
--    une écriture à travers elles contourne les règles RLS des tables. Or anon
--    (l'annuaire) et authenticated (les deux) avaient INSERT, UPDATE et DELETE.
--    Aucun site ni aucune app n'écrit par ces vues : la lecture suffit.
revoke insert, update, delete, truncate, references, trigger
  on public.delivery_persons_directory, public.users_private
  from public, anon, authenticated;

-- 2. Tout compte connecté lisait la table delivery_persons en entier, avec
--    l'e-mail, le numéro de retrait et l'état du dossier de chaque livreur.
--    L'annuaire public passe par la vue. La table ne s'ouvre plus qu'au livreur
--    lui-même, aux administrateurs (règles déjà en place) et aux personnes liées
--    par une course ou une affiliation (suivi de commande des apps installées).
--    Fonction definer : lire delivery_assignments depuis la règle bouclerait,
--    ses propres règles lisant delivery_persons.
create or replace function public.fn_can_see_driver(p_driver uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select auth.uid() is not null and (
    exists (
      select 1
        from delivery_assignments a
        join orders o on o.id = a.order_id
       where a.delivery_person_id = p_driver
         and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())
    )
    or exists (
      select 1
        from seller_delivery_affiliations s
       where s.delivery_person_id = p_driver
         and s.seller_id = auth.uid()
    )
  );
$$;

revoke all on function public.fn_can_see_driver(uuid) from public, anon;
grant execute on function public.fn_can_see_driver(uuid) to authenticated, service_role;

drop policy if exists "Signed-in users can view delivery persons" on public.delivery_persons;
drop policy if exists delivery_persons_select_linked on public.delivery_persons;
create policy delivery_persons_select_linked on public.delivery_persons
  for select to authenticated
  using (public.fn_can_see_driver(id));

-- 3. search_path figé sur les fonctions signalées par Supabase.
alter function public.admin_pending_counts() set search_path to 'public', 'pg_temp';
alter function public.can_view_listing_via_order(uuid, uuid) set search_path to 'public', 'pg_temp';
alter function public.censor_message_content() set search_path to 'public', 'pg_temp';
alter function public.clean_duplicate_push_subscriptions() set search_path to 'public', 'pg_temp';
alter function public.fn_calculate_grouped_delivery_quote(numeric[], numeric) set search_path to 'public', 'pg_temp';
alter function public.fn_clamp_km(numeric) set search_path to 'public', 'pg_temp';
alter function public.fn_delivery_fee(numeric) set search_path to 'public', 'pg_temp';
alter function public.fn_reconcile_road_km(numeric, numeric) set search_path to 'public', 'pg_temp';
alter function public.fn_straight_km(double precision, double precision, double precision, double precision) set search_path to 'public', 'pg_temp';
alter function public.get_admin_feedbacks() set search_path to 'public', 'pg_temp';
alter function public.reply_to_feedback(uuid, text, text) set search_path to 'public', 'pg_temp';

-- 4. Index en double (mêmes colonnes, mêmes conditions).
drop index if exists public.idx_delivery_person;
drop index if exists public.idx_push_sub_user_expo;
