-- Vues et favoris d'une annonce, pour son seul propriétaire (feuille « Actions »).
create or replace function public.listing_owner_stats(p_listing uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'views', coalesce(l.view_count, 0),
    'favorites', (select count(*)::int from favorites f where f.listing_id = l.id)
  )
  from listings l
  where l.id = p_listing and l.user_id = auth.uid();
$$;
revoke execute on function public.listing_owner_stats(uuid) from public, anon;
grant execute on function public.listing_owner_stats(uuid) to authenticated;
