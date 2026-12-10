-- Réglages « Être prévenu » (maquette Réglages) : trois interrupteurs par compte.
-- Pas de ligne = tout activé (comportement d'avant ce réglage).
--   order_updates : push de suivi d'une commande (vendeur, livreur, livraison).
--                   Les annulations et litiges partent toujours. La liste des
--                   notifications dans l'app garde tout l'historique.
--   price_drops   : baisse de prix sur un favori (liste et push).
--   weekly_deals  : campagnes de l'équipe (segments admin).

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.users(id) on delete cascade,
  order_updates boolean not null default true,
  price_drops boolean not null default true,
  weekly_deals boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

drop policy if exists "own notification prefs select" on public.notification_preferences;
create policy "own notification prefs select" on public.notification_preferences
  for select using (auth.uid() = user_id);
drop policy if exists "own notification prefs insert" on public.notification_preferences;
create policy "own notification prefs insert" on public.notification_preferences
  for insert with check (auth.uid() = user_id);
drop policy if exists "own notification prefs update" on public.notification_preferences;
create policy "own notification prefs update" on public.notification_preferences
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.trg_touch_notification_preferences()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists touch_notification_preferences on public.notification_preferences;
create trigger touch_notification_preferences before update on public.notification_preferences
  for each row execute function public.trg_touch_notification_preferences();

-- Baisse de prix coupée : ni ligne dans la liste, ni push.
create or replace function public.fn_notify_user(
  p_user uuid, p_kind text, p_title text, p_body text, p_url text,
  p_data jsonb default '{}'::jsonb, p_push boolean default false
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_tokens text[];
begin
  if p_user is null then return; end if;
  if p_kind = 'price_drop' and exists (
    select 1 from notification_preferences where user_id = p_user and not price_drops
  ) then
    return;
  end if;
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

-- Campagnes : on retire ceux qui ont coupé « Bons plans ».
create or replace function public.get_campaign_target_user_ids(p_segment text)
returns table(id uuid, full_name text, shop_name text, shop_slug text)
language sql security definer set search_path = public as $$
  with subscribed_market_users as (
    select distinct ps.user_id
    from public.push_subscriptions ps
    where ps.is_active = true
      and ps.user_id is not null
      and coalesce(ps.app_type, 'market') = 'market'
  )
  select u.id, u.full_name, u.shop_name, u.shop_slug
  from public.users u
  inner join subscribed_market_users smu on smu.user_id = u.id
  where coalesce(u.banned, false) = false
    and u.deleted_at is null
    and not exists (
      select 1 from public.notification_preferences np
      where np.user_id = u.id and not np.weekly_deals
    )
    and (
      (p_segment = 'dormant'
        and not exists (select 1 from public.listings l where l.user_id = u.id and l.status <> 'deleted')
        and not exists (select 1 from public.orders o where o.buyer_id = u.id and o.status <> 'cancelled'))
      or (p_segment = 'active_seller'
        and exists (select 1 from public.listings l where l.user_id = u.id and l.status = 'active'))
      or (p_segment = 'seller_no_promo'
        and exists (select 1 from public.listings l where l.user_id = u.id and l.status = 'active')
        and not exists (
          select 1 from public.listings lp
          where lp.user_id = u.id and lp.status = 'active'
            and lp.original_price is not null and lp.original_price > lp.price))
      or (p_segment = 'buyer_cancelled'
        and exists (select 1 from public.orders oc where oc.buyer_id = u.id and oc.status = 'cancelled')
        and not exists (select 1 from public.orders ov where ov.buyer_id = u.id and ov.status <> 'cancelled'))
    );
$$;

-- Seul le serveur (clé service) choisit les destinataires d'une campagne :
-- la fonction ne doit pas lister les abonnés à un visiteur.
revoke execute on function public.get_campaign_target_user_ids(text) from public, anon, authenticated;
grant execute on function public.get_campaign_target_user_ids(text) to service_role;
