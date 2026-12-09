-- Notifications in-app par utilisateur, suivi de boutique, alertes de recherche.
-- Migration purement additive : aucune table existante n'est modifiée.
-- Chaque trigger avale ses propres erreurs : une notification ratée ne doit
-- jamais bloquer une commande, un message ou une annonce.

-- 1. Tables ---------------------------------------------------------------

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('order', 'order_ok', 'message', 'price_drop', 'shop_listing', 'search_alert', 'system')),
  title text not null,
  body text,
  url text,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists user_notifications_user_created_idx on public.user_notifications (user_id, created_at desc);
create index if not exists user_notifications_unread_idx on public.user_notifications (user_id) where read_at is null;

create table if not exists public.shop_follows (
  follower_id uuid not null references public.users(id) on delete cascade,
  seller_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, seller_id),
  check (follower_id <> seller_id)
);
create index if not exists shop_follows_seller_idx on public.shop_follows (seller_id);

create table if not exists public.search_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  query text not null check (length(trim(query)) between 2 and 80),
  category text,
  district text,
  max_price integer check (max_price is null or max_price > 0),
  last_notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists search_alerts_user_idx on public.search_alerts (user_id);

-- 2. RLS -------------------------------------------------------------------

alter table public.user_notifications enable row level security;
alter table public.shop_follows enable row level security;
alter table public.search_alerts enable row level security;

drop policy if exists "own notifications read" on public.user_notifications;
create policy "own notifications read" on public.user_notifications
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own notifications mark read" on public.user_notifications;
create policy "own notifications mark read" on public.user_notifications
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own notifications delete" on public.user_notifications;
create policy "own notifications delete" on public.user_notifications
  for delete to authenticated using (user_id = (select auth.uid()));
-- Le client ne peut changer que read_at ; l'insertion passe par les triggers.
revoke insert, update on public.user_notifications from anon, authenticated;
grant select, delete on public.user_notifications to authenticated;
grant update (read_at) on public.user_notifications to authenticated;

drop policy if exists "own follows read" on public.shop_follows;
create policy "own follows read" on public.shop_follows
  for select to authenticated using (follower_id = (select auth.uid()));
drop policy if exists "own follows add" on public.shop_follows;
create policy "own follows add" on public.shop_follows
  for insert to authenticated with check (follower_id = (select auth.uid()));
drop policy if exists "own follows remove" on public.shop_follows;
create policy "own follows remove" on public.shop_follows
  for delete to authenticated using (follower_id = (select auth.uid()));
revoke update on public.shop_follows from anon, authenticated;

drop policy if exists "own alerts" on public.search_alerts;
create policy "own alerts" on public.search_alerts
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 10 alertes maximum par personne.
create or replace function public.trg_search_alerts_limit()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select count(*) from search_alerts where user_id = new.user_id) >= 10 then
    raise exception 'Vous avez déjà 10 alertes. Supprimez-en une pour en créer une autre.';
  end if;
  return new;
end $$;
drop trigger if exists search_alerts_limit on public.search_alerts;
create trigger search_alerts_limit before insert on public.search_alerts
  for each row execute function public.trg_search_alerts_limit();

-- 3. Fonctions publiques -----------------------------------------------------

-- Nombre d'abonnés d'une boutique, lisible par tous sans exposer qui suit qui.
create or replace function public.shop_follower_count(p_seller uuid)
returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from shop_follows where seller_id = p_seller;
$$;
grant execute on function public.shop_follower_count(uuid) to anon, authenticated;

create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n int;
begin
  update user_notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke execute on function public.mark_notifications_read(uuid[]) from anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- 4. Aides internes ----------------------------------------------------------

create or replace function public.fn_fcfa(p integer)
returns text language sql immutable as $$
  select replace(to_char(coalesce(p, 0), 'FM999,999,999'), ',', ' ') || ' F';
$$;

create or replace function public.fn_display_name(p_user uuid)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(nullif(trim(shop_name), ''), nullif(trim(full_name), ''), 'Un membre') from users where id = p_user;
$$;
revoke execute on function public.fn_display_name(uuid) from anon, authenticated;

-- Crée la notification et, si demandé, envoie le push Expo aux appareils DaloaMarket.
create or replace function public.fn_notify_user(
  p_user uuid, p_kind text, p_title text, p_body text, p_url text, p_data jsonb default '{}'::jsonb, p_push boolean default false
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_tokens text[];
begin
  if p_user is null then return; end if;
  insert into user_notifications (user_id, kind, title, body, url, data)
  values (p_user, p_kind, p_title, p_body, p_url, coalesce(p_data, '{}'::jsonb));
  if p_push then
    select array_agg(distinct expo_push_token) into v_tokens
      from push_subscriptions
     where user_id = p_user and is_active and app_type = 'market' and expo_push_token is not null;
    if v_tokens is not null then
      perform fn_push_expo(v_tokens, p_title, coalesce(p_body, ''), coalesce(p_data, '{}'::jsonb) || jsonb_build_object('url', p_url));
    end if;
  end if;
exception when others then
  raise warning 'fn_notify_user: %', sqlerrm;
end $$;
revoke execute on function public.fn_notify_user(uuid, text, text, text, text, jsonb, boolean) from anon, authenticated;

-- 5. Commandes ---------------------------------------------------------------

create or replace function public.trg_notify_orders()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_title text;
  v_item text;
  v_data jsonb;
  v_url text;
begin
  if coalesce(new.order_type, 'marketplace') = 'express' then return null; end if;
  select title into v_title from listings where id = new.listing_id;
  v_item := coalesce(v_title, 'votre article');
  v_data := jsonb_build_object('order_id', new.id, 'listing_id', new.listing_id);
  v_url := '/order/' || new.id;

  if tg_op = 'INSERT' then
    perform fn_notify_user(new.seller_id, 'order', 'Nouvelle commande : ' || v_item,
      fn_display_name(new.buyer_id) || ' · ' || fn_fcfa(new.product_amount), v_url, v_data);
    return null;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'in_transit' then
      perform fn_notify_user(new.buyer_id, 'order', 'Votre colis est en route', v_item, v_url, v_data);
    elsif new.status in ('delivered', 'completed') and old.status not in ('delivered', 'completed') then
      perform fn_notify_user(new.buyer_id, 'order_ok', 'Livré. Notez ' || fn_display_name(new.seller_id), v_item, v_url, v_data);
      perform fn_notify_user(new.seller_id, 'order_ok', 'Vente terminée : ' || v_item,
        'Vous recevez ' || fn_fcfa(coalesce(new.product_amount, 0) - coalesce(new.platform_commission, 0)), v_url, v_data);
    elsif new.status = 'cancelled' then
      perform fn_notify_user(new.buyer_id, 'order', 'Commande annulée', v_item, v_url, v_data);
      perform fn_notify_user(new.seller_id, 'order', 'Commande annulée', v_item, v_url, v_data);
    end if;
  end if;
  return null;
exception when others then
  raise warning 'trg_notify_orders: %', sqlerrm;
  return null;
end $$;
drop trigger if exists notify_orders on public.orders;
create trigger notify_orders after insert or update of status on public.orders
  for each row execute function public.trg_notify_orders();

create or replace function public.trg_notify_assignments()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o record; v_title text; v_data jsonb;
begin
  if new.status is not distinct from old.status then return null; end if;
  select id, buyer_id, seller_id, listing_id, order_type into o from orders where id = new.order_id;
  if o.id is null or coalesce(o.order_type, 'marketplace') = 'express' then return null; end if;
  select title into v_title from listings where id = o.listing_id;
  v_data := jsonb_build_object('order_id', o.id, 'listing_id', o.listing_id);
  if old.status = 'pending_seller_confirmation' and new.status = 'awaiting_pickup' then
    perform fn_notify_user(o.buyer_id, 'order_ok', fn_display_name(o.seller_id) || ' a confirmé votre commande',
      coalesce(v_title, ''), '/order/' || o.id, v_data);
  elsif new.status = 'picked_up' then
    perform fn_notify_user(o.buyer_id, 'order', 'Le livreur a récupéré votre colis',
      coalesce(v_title, ''), '/order/' || o.id, v_data);
  end if;
  return null;
exception when others then
  raise warning 'trg_notify_assignments: %', sqlerrm;
  return null;
end $$;
drop trigger if exists notify_assignments on public.delivery_assignments;
create trigger notify_assignments after update of status on public.delivery_assignments
  for each row execute function public.trg_notify_assignments();

-- 6. Messages : une ligne par conversation, rafraîchie tant qu'elle n'est pas lue.

create or replace function public.trg_notify_messages()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_existing uuid; v_name text; v_preview text;
begin
  if new.receiver_id is null or new.receiver_id = new.sender_id then return null; end if;
  v_name := fn_display_name(new.sender_id);
  v_preview := left(coalesce(new.content, ''), 80);
  select id into v_existing from user_notifications
   where user_id = new.receiver_id and kind = 'message' and read_at is null
     and data->>'partner_id' = new.sender_id::text
     and coalesce(data->>'listing_id', '') = coalesce(new.listing_id::text, '')
   order by created_at desc limit 1;
  if v_existing is not null then
    update user_notifications set body = v_preview, created_at = now() where id = v_existing;
  else
    perform fn_notify_user(new.receiver_id, 'message', 'Nouveau message de ' || v_name, v_preview,
      '/chat/' || new.sender_id, jsonb_build_object('partner_id', new.sender_id, 'listing_id', new.listing_id));
  end if;
  return null;
exception when others then
  raise warning 'trg_notify_messages: %', sqlerrm;
  return null;
end $$;
drop trigger if exists notify_messages on public.messages;
create trigger notify_messages after insert on public.messages
  for each row execute function public.trg_notify_messages();

-- 7. Baisse de prix sur un favori (le journal listing_price_drops existe déjà).

create or replace function public.trg_notify_price_drop()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare l record; f record;
begin
  select id, title, user_id, status into l from listings where id = new.listing_id;
  if l.id is null or l.status <> 'active' then return null; end if;
  for f in select distinct user_id from favorites where listing_id = l.id and user_id <> l.user_id loop
    perform fn_notify_user(f.user_id, 'price_drop', 'Baisse de prix : ' || l.title,
      fn_fcfa(new.new_price) || ' au lieu de ' || fn_fcfa(new.old_price),
      '/listing/' || l.id, jsonb_build_object('listing_id', l.id), true);
  end loop;
  return null;
exception when others then
  raise warning 'trg_notify_price_drop: %', sqlerrm;
  return null;
end $$;
drop trigger if exists notify_price_drop on public.listing_price_drops;
create trigger notify_price_drop after insert on public.listing_price_drops
  for each row execute function public.trg_notify_price_drop();

-- 8. Nouvelle annonce : abonnés de la boutique, puis alertes de recherche.

create or replace function public.trg_notify_new_listing()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_shop text;
  v_text text;
  r record;
  v_notified uuid[] := array[]::uuid[];
begin
  if new.status <> 'active' then return null; end if;
  v_shop := fn_display_name(new.user_id);

  for r in select follower_id from shop_follows where seller_id = new.user_id loop
    perform fn_notify_user(r.follower_id, 'shop_listing', v_shop || ' a publié : ' || new.title,
      fn_fcfa(new.price), '/listing/' || new.id,
      jsonb_build_object('listing_id', new.id, 'seller_id', new.user_id), true);
    v_notified := v_notified || r.follower_id;
  end loop;

  v_text := lower(coalesce(new.title, '') || ' ' || coalesce(new.description, '') || ' ' || coalesce(new.category, ''));
  for r in
    select distinct on (a.user_id) a.id, a.user_id, a.query
      from search_alerts a
     where a.user_id <> new.user_id
       and not (a.user_id = any(v_notified))
       and v_text like '%' || lower(trim(a.query)) || '%'
       and (a.category is null or a.category = new.category)
       and (a.district is null or a.district = new.district)
       and (a.max_price is null or new.price <= a.max_price)
       and (a.last_notified_at is null or a.last_notified_at < now() - interval '15 minutes')
     order by a.user_id, a.created_at
  loop
    perform fn_notify_user(r.user_id, 'search_alert', 'Alerte « ' || r.query || ' » : ' || new.title,
      fn_fcfa(new.price) || coalesce(' · ' || new.district, ''), '/listing/' || new.id,
      jsonb_build_object('listing_id', new.id, 'alert_id', r.id), true);
    update search_alerts set last_notified_at = now() where id = r.id;
  end loop;
  return null;
exception when others then
  raise warning 'trg_notify_new_listing: %', sqlerrm;
  return null;
end $$;
drop trigger if exists notify_new_listing on public.listings;
create trigger notify_new_listing after insert on public.listings
  for each row execute function public.trg_notify_new_listing();

-- 9. Ménage : on garde 90 jours de notifications.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'purge_user_notifications') then
    perform cron.unschedule('purge_user_notifications');
  end if;
  perform cron.schedule('purge_user_notifications', '30 3 * * *',
    $c$delete from public.user_notifications where created_at < now() - interval '90 days'$c$);
end $$;

-- 10. Temps réel pour le badge de la cloche.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'user_notifications') then
    alter publication supabase_realtime add table public.user_notifications;
  end if;
end $$;

-- 11. Fonctions internes : pas d'exécution directe depuis l'API (droit PUBLIC retiré).
alter function public.fn_fcfa(integer) set search_path = public, pg_temp;
revoke execute on function public.fn_display_name(uuid) from public, anon, authenticated;
revoke execute on function public.fn_notify_user(uuid, text, text, text, text, jsonb, boolean) from public, anon, authenticated;
revoke execute on function public.trg_notify_orders() from public, anon, authenticated;
revoke execute on function public.trg_notify_assignments() from public, anon, authenticated;
revoke execute on function public.trg_notify_messages() from public, anon, authenticated;
revoke execute on function public.trg_notify_price_drop() from public, anon, authenticated;
revoke execute on function public.trg_notify_new_listing() from public, anon, authenticated;
revoke execute on function public.trg_search_alerts_limit() from public, anon, authenticated;
revoke execute on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
