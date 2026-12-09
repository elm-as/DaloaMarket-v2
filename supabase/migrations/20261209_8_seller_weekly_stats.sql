-- Écran Statistiques du vendeur : la semaine en un coup d'oeil.
-- listing_views garde une ligne par visiteur et par annonce avec la date de sa
-- dernière visite : un visiteur compte le jour où il est passé pour la dernière fois.
create or replace function public.seller_weekly_stats()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_since timestamptz := date_trunc('day', now() at time zone 'Africa/Abidjan') at time zone 'Africa/Abidjan' - interval '6 days';
  v_days jsonb; v_visitors int; v_favorites int; v_messages int; v_sales int; v_focus jsonb; v_active int;
begin
  if v_uid is null then return null; end if;

  select jsonb_agg(jsonb_build_object('day', d::date, 'visitors', coalesce(c.n, 0)) order by d)
    into v_days
  from generate_series((now() at time zone 'Africa/Abidjan')::date - 6, (now() at time zone 'Africa/Abidjan')::date, interval '1 day') d
  left join (
    select (v.last_viewed_at at time zone 'Africa/Abidjan')::date as day, count(*)::int n
    from listing_views v join listings l on l.id = v.listing_id
    where l.user_id = v_uid and v.last_viewed_at >= v_since
    group by 1
  ) c on c.day = d::date;

  select count(*)::int into v_visitors
  from listing_views v join listings l on l.id = v.listing_id
  where l.user_id = v_uid and v.last_viewed_at >= v_since;

  select count(*)::int into v_favorites
  from favorites f join listings l on l.id = f.listing_id
  where l.user_id = v_uid and f.created_at >= v_since;

  -- Personnes différentes qui ont écrit au sujet d'une annonce du vendeur.
  select count(distinct m.sender_id)::int into v_messages
  from messages m join listings l on l.id = m.listing_id
  where l.user_id = v_uid and m.receiver_id = v_uid and m.sender_id <> v_uid and m.created_at >= v_since;

  select count(*)::int into v_sales
  from orders o
  where o.seller_id = v_uid and o.created_at >= v_since and o.status not in ('cancelled', 'pending_payment');

  select count(*)::int into v_active from listings where user_id = v_uid and status = 'active';

  -- L'annonce à travailler : beaucoup vue, jamais commandée.
  select jsonb_build_object(
      'listing_id', l.id, 'title', l.title, 'price', l.price,
      'visitors', x.visitors,
      'favorites', (select count(*)::int from favorites f where f.listing_id = l.id))
    into v_focus
  from listings l
  join (select listing_id, count(*)::int visitors from listing_views group by listing_id) x on x.listing_id = l.id
  where l.user_id = v_uid and l.status = 'active' and x.visitors >= 10
    and not exists (select 1 from orders o where o.listing_id = l.id and o.status not in ('cancelled', 'pending_payment'))
  order by x.visitors desc
  limit 1;

  return jsonb_build_object(
    'days', coalesce(v_days, '[]'::jsonb),
    'visitors', v_visitors,
    'favorites', v_favorites,
    'messages', v_messages,
    'sales', v_sales,
    'active_listings', v_active,
    'focus', v_focus
  );
end;
$$;
revoke execute on function public.seller_weekly_stats() from public, anon;
grant execute on function public.seller_weekly_stats() to authenticated;
