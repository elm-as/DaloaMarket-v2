-- Liste d'attente « Me prévenir quand c'est de retour » (maquettes Option et Stock).
-- variant_key = id de la variante, ou sa position dans listings.variants, ou '' pour l'annonce entière.

-- Nouveau type de notification : retour en stock.
alter table public.user_notifications drop constraint if exists user_notifications_kind_check;
alter table public.user_notifications add constraint user_notifications_kind_check
  check (kind in ('order', 'order_ok', 'message', 'price_drop', 'shop_listing', 'search_alert', 'restock', 'system'));

create table if not exists public.stock_waitlist (
  user_id uuid not null references public.users(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  variant_key text not null default '',
  variant_label text,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id, variant_key)
);
create index if not exists stock_waitlist_listing_idx on public.stock_waitlist (listing_id);

alter table public.stock_waitlist enable row level security;
drop policy if exists "own waitlist read" on public.stock_waitlist;
create policy "own waitlist read" on public.stock_waitlist
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own waitlist add" on public.stock_waitlist;
create policy "own waitlist add" on public.stock_waitlist
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and not exists (select 1 from public.listings l where l.id = listing_id and l.user_id = (select auth.uid()))
  );
drop policy if exists "own waitlist remove" on public.stock_waitlist;
create policy "own waitlist remove" on public.stock_waitlist
  for delete to authenticated using (user_id = (select auth.uid()));
revoke update on public.stock_waitlist from anon, authenticated;

-- Pour le vendeur : combien de personnes attendent, option par option.
create or replace function public.listing_waitlist_counts(p_listing uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(variant_key, n), '{}'::jsonb)
  from (
    select w.variant_key, count(*)::int n
      from stock_waitlist w
      join listings l on l.id = w.listing_id
     where w.listing_id = p_listing and l.user_id = auth.uid()
     group by w.variant_key
  ) t;
$$;
revoke execute on function public.listing_waitlist_counts(uuid) from public, anon;
grant execute on function public.listing_waitlist_counts(uuid) to authenticated;

-- Stock d'une variante dans le tableau JSON (clé = id, sinon position).
create or replace function public.fn_variant_stock(p_variants jsonb, p_key text)
returns integer language sql immutable set search_path = public, pg_temp as $$
  select coalesce((
    select (v.elem->>'stock')::int
      from jsonb_array_elements(coalesce(p_variants, '[]'::jsonb)) with ordinality as v(elem, idx)
     where coalesce(v.elem->>'id', (v.idx - 1)::text) = p_key
     limit 1
  ), 0);
$$;

-- Retour en stock : on prévient (notification + push) puis on vide la file.
create or replace function public.trg_notify_restock()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare w record; v_back boolean;
begin
  if new.status <> 'active' then return null; end if;
  for w in select * from stock_waitlist where listing_id = new.id loop
    if w.variant_key = '' then
      v_back := coalesce(new.stock, 0) > 0 and (old.status <> 'active' or coalesce(old.stock, 0) <= 0);
    else
      v_back := fn_variant_stock(new.variants, w.variant_key) > 0
        and (old.status <> 'active' or fn_variant_stock(old.variants, w.variant_key) <= 0);
    end if;
    if v_back then
      perform fn_notify_user(w.user_id, 'restock', 'De retour : ' || new.title || coalesce(' (' || w.variant_label || ')', ''),
        fn_fcfa(new.price), '/listing/' || new.id,
        jsonb_build_object('listing_id', new.id), true);
      delete from stock_waitlist where user_id = w.user_id and listing_id = w.listing_id and variant_key = w.variant_key;
    end if;
  end loop;
  return null;
exception when others then
  raise warning 'trg_notify_restock: %', sqlerrm;
  return null;
end $$;
drop trigger if exists notify_restock on public.listings;
create trigger notify_restock after update of stock, variants, status on public.listings
  for each row execute function public.trg_notify_restock();
revoke execute on function public.trg_notify_restock() from public, anon, authenticated;
