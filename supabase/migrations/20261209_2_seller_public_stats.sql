-- Chiffres publics d'un vendeur : ventes terminées et temps de réponse médian
-- (délai entre un message reçu et la réponse suivante du vendeur, 60 derniers jours).
create or replace function public.seller_public_stats(p_seller uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with sales as (
    select count(*)::int n from orders
     where seller_id = p_seller and status in ('delivered', 'completed')
       and coalesce(order_type, 'marketplace') <> 'express'
  ),
  received as (
    select m.sender_id, m.created_at from messages m
     where m.receiver_id = p_seller and m.created_at > now() - interval '60 days'
     order by m.created_at desc limit 300
  ),
  delays as (
    select extract(epoch from (r2.created_at - r.created_at)) / 60.0 as mins
      from received r
      cross join lateral (
        select created_at from messages
         where sender_id = p_seller and receiver_id = r.sender_id and created_at > r.created_at
         order by created_at limit 1
      ) r2
     where r2.created_at < r.created_at + interval '2 days'
  )
  select jsonb_build_object(
    'sales', (select n from sales),
    'response_minutes', (select case when count(*) >= 3 then round(percentile_cont(0.5) within group (order by mins))::int end from delays)
  );
$$;
revoke execute on function public.seller_public_stats(uuid) from public;
grant execute on function public.seller_public_stats(uuid) to anon, authenticated;
