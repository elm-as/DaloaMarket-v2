-- Page « Fêtes » : les cadeaux du jour.
-- Chaque matin à 6 h (heure de Daloa, UTC), une nouvelle sélection, la même
-- pour tout le monde. Pas de table : l'ordre vient d'un hachage (annonce + jour).
-- Les catégories alternent pour varier les paquets.

create or replace function public.daily_gift_listings(p_count integer default 12)
returns table (
  id uuid,
  title text,
  price integer,
  original_price integer,
  photo text,
  category text,
  district text,
  shop_name text
)
language sql
stable
security invoker
set search_path = public
as $$
  with day as (
    select to_char((now() at time zone 'Africa/Abidjan') - interval '6 hours', 'YYYY-MM-DD') as d
  ),
  pool as (
    select l.id, l.title, l.price, l.original_price, l.photos[1] as photo, l.category, l.district,
           coalesce(nullif(u.shop_name, ''), split_part(coalesce(u.full_name, ''), ' ', 1)) as shop_name,
           md5(l.id::text || (select d from day)) as h
    from listings l
    join users u on u.id = l.user_id
    where l.status = 'active'
      and coalesce(array_length(l.photos, 1), 0) > 0
      and l.price between 1000 and 150000
      and (l.stock is null or l.stock > 0)
      and coalesce(u.banned, false) = false
      and u.deleted_at is null
  ),
  ranked as (
    select *, row_number() over (partition by category order by h) as rn from pool
  )
  select id, title, price, original_price, photo, category, district, shop_name
  from ranked
  order by rn, h
  limit least(greatest(coalesce(p_count, 12), 1), 24);
$$;

grant execute on function public.daily_gift_listings(integer) to anon, authenticated;
