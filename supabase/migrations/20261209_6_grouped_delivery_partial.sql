-- Livraisons groupées (plusieurs boutiques, un seul livreur) : cas partiels et codes.
--
-- Règles :
--  * Un seul code de livraison pour toute la tournée (le client voit un livreur).
--    Les codes de collecte restent un par boutique et deviennent obligatoires.
--  * Une boutique annulée (vendeur, acheteur, livreur qui trouve porte close) sort
--    de la tournée : remboursement si payé en ligne, le reste continue.
--  * Le client ne paie jamais plus cher après coup. Si la boutique qui portait
--    les frais pleins disparaît, DaloaMarket complète la paie du livreur.
--  * À la remise, seules les commandes réellement collectées sont livrées et
--    payées. Le client peut refuser un article : en ligne, l'argent reste bloqué
--    (litige) ; en espèces, il ne le paie pas. Le livreur le rapporte au vendeur.
--  * Retrait en boutique : un code par boutique (inchangé).

-- 1. Colonnes ------------------------------------------------------------------
alter table public.delivery_group_runs add column if not exists driver_topup integer not null default 0;
alter table public.delivery_group_runs add column if not exists driver_topup_paid boolean not null default false;
alter table public.delivery_group_runs drop constraint if exists delivery_group_runs_status_check;
alter table public.delivery_group_runs add constraint delivery_group_runs_status_check
  check (status in ('awaiting_pickup', 'accepted', 'in_pickup', 'in_transit', 'delivered', 'partially_delivered', 'cancelled'));

alter table public.delivery_assignments add column if not exists return_to_seller boolean not null default false;
alter table public.delivery_assignments add column if not exists return_confirmed_at timestamptz;

alter table public.users add column if not exists seller_missed_pickups integer not null default 0;

-- 2. Recalcul d'une tournée après un changement ----------------------------------
create or replace function public.fn_group_recompute(p_group uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_stops jsonb; v_active int; v_picked int; v_fees numeric[]; v_paid int;
  v_expected int; v_topup int; v_next text;
begin
  select grouped_stops into v_stops from delivery_assignments
   where delivery_group_id = p_group order by created_at limit 1;
  if v_stops is null then return; end if;

  select coalesce(jsonb_agg(
           case when o.status = 'cancelled' and coalesce(e.s->>'status', '') <> 'cancelled'
                then e.s || jsonb_build_object('status', 'cancelled', 'cancel_reason', o.cancel_reason)
                else e.s end
           order by e.idx), '[]'::jsonb)
    into v_stops
    from jsonb_array_elements(v_stops) with ordinality as e(s, idx)
    left join orders o on o.delivery_group_id = p_group and o.seller_id = (e.s->>'seller_id')::uuid;

  select count(*) filter (where s->>'status' <> 'cancelled'),
         count(*) filter (where s->>'status' = 'picked_up')
    into v_active, v_picked
    from jsonb_array_elements(v_stops) s;

  select array_agg(coalesce(delivery_fee, 0) + coalesce(grouped_delivery_discount, 0)),
         coalesce(sum(delivery_fee), 0)
    into v_fees, v_paid
    from orders where delivery_group_id = p_group and status <> 'cancelled';

  v_expected := coalesce((fn_calculate_grouped_delivery_quote(v_fees, 300)->>'total_grouped_fee')::numeric, 0)::int;
  v_topup := greatest(0, v_expected - v_paid);

  update delivery_assignments
     set grouped_stops = v_stops, group_total_stops = v_active, group_completed_stops = v_picked, updated_at = now()
   where delivery_group_id = p_group;

  if v_active = 0 then
    update delivery_assignments set status = 'cancelled', updated_at = now()
     where delivery_group_id = p_group and status not in ('delivered', 'auto_released', 'disputed', 'cancelled');
    update delivery_group_runs set status = 'cancelled', updated_at = now() where id = p_group;
    return;
  end if;

  v_next := case when v_picked = 0 then 'accepted' when v_picked < v_active then 'picked_up' else 'in_transit' end;
  update delivery_assignments set status = v_next, updated_at = now()
   where delivery_group_id = p_group and status in ('accepted', 'picked_up', 'in_transit')
     and order_id in (select id from orders where delivery_group_id = p_group and status not in ('cancelled', 'disputed', 'delivered', 'completed'));

  update delivery_group_runs
     set total_delivery_price = v_expected,
         driver_earning = v_expected - round(v_expected * 0.10),
         platform_fee = round(v_expected * 0.10),
         driver_topup = case when driver_topup_paid then driver_topup else v_topup end,
         status = case when status in ('delivered', 'partially_delivered', 'cancelled') then status
                       when v_next = 'in_transit' then 'in_transit'
                       when v_next = 'picked_up' then 'in_pickup'
                       else status end,
         updated_at = now()
   where id = p_group;
end $$;
revoke execute on function public.fn_group_recompute(uuid) from public, anon, authenticated;

-- 3. Une commande groupée annulée sort de la tournée ------------------------------
create or replace function public.trg_group_order_cancelled()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.delivery_group_id is null or new.status <> 'cancelled' or old.status = 'cancelled' then return null; end if;
  update delivery_assignments set status = 'cancelled', updated_at = now()
   where order_id = new.id and status not in ('delivered', 'auto_released', 'cancelled');
  perform fn_group_recompute(new.delivery_group_id);
  return null;
exception when others then
  raise warning 'trg_group_order_cancelled: %', sqlerrm;
  return null;
end $$;
drop trigger if exists group_order_cancelled on public.orders;
create trigger group_order_cancelled after update of status on public.orders
  for each row execute function public.trg_group_order_cancelled();
revoke execute on function public.trg_group_order_cancelled() from public, anon, authenticated;

-- 4. Création du groupe : un seul code de livraison -----------------------------
create or replace function public.setup_grouped_delivery_run(
  p_order_ids uuid[], p_dropoff_address text, p_dropoff_district text default null,
  p_dropoff_lat double precision default null, p_dropoff_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_caller_id uuid := auth.uid(); v_buyer_id uuid; v_group_id uuid; v_existing_group uuid;
  v_rec record; v_idx integer := 0; v_fees numeric[] := '{}';
  v_quote jsonb; v_grouped_total numeric; v_savings numeric;
  v_stops jsonb := '[]'::jsonb; v_primary_order uuid := null;
  v_new_fee integer; v_discount integer; v_code text;
begin
  if p_order_ids is null or cardinality(p_order_ids) <= 1 then
    return jsonb_build_object('success', false, 'reason', 'not_enough_orders');
  end if;

  select buyer_id, delivery_group_id into v_buyer_id, v_existing_group from orders where id = p_order_ids[1];
  if v_buyer_id is null then return jsonb_build_object('success', false, 'reason', 'orders_not_found'); end if;
  if v_caller_id is not null and v_caller_id <> v_buyer_id and not is_admin_or_service_role() then
    return jsonb_build_object('success', false, 'reason', 'unauthorized');
  end if;
  if v_existing_group is not null then
    return jsonb_build_object('success', true, 'group_id', v_existing_group, 'already_grouped', true);
  end if;

  v_group_id := gen_random_uuid();
  perform set_config('app.OrderUpdateAuthorized', 'true', true);

  for v_rec in
    select o.id as order_id, o.seller_id, coalesce(o.delivery_fee, 500)::numeric as delivery_fee,
           u.shop_name, u.full_name, u.district, u.shop_latitude, u.shop_longitude, u.phone
      from orders o left join users u on u.id = o.seller_id
     where o.id = any(p_order_ids) and o.buyer_id = v_buyer_id
     order by coalesce(o.delivery_fee, 500) desc, o.created_at asc
  loop
    v_idx := v_idx + 1;
    v_fees := v_fees || v_rec.delivery_fee;
    if v_idx = 1 then
      v_primary_order := v_rec.order_id; v_new_fee := v_rec.delivery_fee::integer; v_discount := 0;
    else
      v_new_fee := least(v_rec.delivery_fee::integer, 300);
      v_discount := greatest(0, v_rec.delivery_fee::integer - v_new_fee);
    end if;

    v_stops := v_stops || jsonb_build_object(
      'stop_index', v_idx, 'seller_id', v_rec.seller_id,
      'shop_name', coalesce(v_rec.shop_name, v_rec.full_name, 'Boutique'),
      'address', coalesce(v_rec.district, 'Daloa'), 'district', v_rec.district,
      'latitude', v_rec.shop_latitude, 'longitude', v_rec.shop_longitude,
      'phone', v_rec.phone, 'status', 'pending');

    update orders
       set delivery_group_id = v_group_id, is_grouped = true, grouped_stop_index = v_idx,
           delivery_fee = v_new_fee, grouped_delivery_discount = v_discount,
           total_amount = greatest(0, product_amount + v_new_fee + coalesce(reserve_fee, 0)),
           updated_at = now()
     where id = v_rec.order_id;
  end loop;

  if v_idx <= 1 then return jsonb_build_object('success', false, 'reason', 'not_enough_valid_orders'); end if;

  v_quote := fn_calculate_grouped_delivery_quote(v_fees, 300);
  v_grouped_total := coalesce((v_quote->>'total_grouped_fee')::numeric, 500);
  v_savings := coalesce((v_quote->>'savings')::numeric, 0);

  -- Un seul code pour toute la livraison : celui de la commande principale.
  select nullif(delivery_otp, '') into v_code from delivery_assignments where order_id = v_primary_order;
  v_code := coalesce(v_code, lpad(floor(random() * 1000000)::int::text, 6, '0'));

  update delivery_assignments
     set delivery_group_id = v_group_id, is_grouped = true, group_total_stops = v_idx,
         group_completed_stops = 0, grouped_stops = v_stops, delivery_otp = v_code,
         delivery_price = case when order_id = v_primary_order then v_grouped_total else 300 end,
         updated_at = now()
   where order_id = any(p_order_ids);

  insert into delivery_group_runs (
    id, buyer_id, total_sellers, status, total_delivery_price, driver_earning, platform_fee,
    buyer_discount, dropoff_address, dropoff_district, dropoff_lat, dropoff_lng
  ) values (
    v_group_id, v_buyer_id, v_idx, 'awaiting_pickup', v_grouped_total,
    round(v_grouped_total * 0.90), round(v_grouped_total * 0.10), v_savings,
    coalesce(nullif(trim(p_dropoff_address), ''), 'Daloa'), p_dropoff_district, p_dropoff_lat, p_dropoff_lng);

  return jsonb_build_object('success', true, 'group_id', v_group_id, 'total_stops', v_idx,
    'total_grouped_fee', v_grouped_total, 'savings', v_savings);
end $$;

-- 5. Collecte d'un arrêt : code du vendeur obligatoire --------------------------
create or replace function public.confirm_grouped_pickup_stop(
  p_assignment_id uuid, p_stop_index integer, p_seller_id uuid, p_notes text default null, p_otp_code text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_driver uuid; v_assign record; v_group uuid; v_seller uuid := p_seller_id;
  v_order record; v_stop_assign record; v_stops jsonb; v_active int; v_picked int;
begin
  if auth.uid() is null then return jsonb_build_object('success', false, 'reason', 'unauthenticated'); end if;
  select id into v_driver from delivery_persons where user_id = auth.uid();
  if v_driver is null then return jsonb_build_object('success', false, 'reason', 'driver_not_found'); end if;
  select * into v_assign from delivery_assignments where id = p_assignment_id;
  if not found then return jsonb_build_object('success', false, 'reason', 'assignment_not_found'); end if;
  if v_assign.delivery_person_id is distinct from v_driver then
    return jsonb_build_object('success', false, 'reason', 'unauthorized');
  end if;
  v_group := v_assign.delivery_group_id;
  if v_group is null then return jsonb_build_object('success', false, 'reason', 'not_grouped'); end if;

  if v_seller is null then
    select (s->>'seller_id')::uuid into v_seller from jsonb_array_elements(v_assign.grouped_stops) s
     where (s->>'stop_index')::int = p_stop_index limit 1;
  end if;

  select * into v_order from orders where delivery_group_id = v_group and seller_id = v_seller for update;
  if not found then return jsonb_build_object('success', false, 'reason', 'stop_not_found'); end if;
  if v_order.status = 'cancelled' then
    return jsonb_build_object('success', false, 'reason', 'stop_cancelled', 'error', 'Cette boutique a été retirée de la tournée.');
  end if;
  if v_order.status not in ('paid', 'pending') then
    return jsonb_build_object('success', true, 'already', true);
  end if;

  select * into v_stop_assign from delivery_assignments where order_id = v_order.id;
  if coalesce(trim(p_otp_code), '') = '' then
    return jsonb_build_object('success', false, 'reason', 'otp_required', 'error', 'Demandez le code de collecte au vendeur.');
  end if;
  if coalesce(v_stop_assign.pickup_otp_attempts, 0) >= 5 then
    return jsonb_build_object('success', false, 'reason', 'too_many_attempts', 'error', 'Trop d''essais. Contactez le support.');
  end if;
  if coalesce(v_stop_assign.pickup_otp, '') <> trim(p_otp_code) then
    update delivery_assignments set pickup_otp_attempts = coalesce(pickup_otp_attempts, 0) + 1, updated_at = now()
     where id = v_stop_assign.id;
    return jsonb_build_object('success', false, 'reason', 'invalid_otp', 'error', 'Code de collecte invalide pour cette boutique.',
      'attempts', coalesce(v_stop_assign.pickup_otp_attempts, 0) + 1, 'max_attempts', 5);
  end if;

  perform set_config('app.OrderUpdateAuthorized', 'true', true);
  select jsonb_agg(case when (e.s->>'seller_id')::uuid = v_seller
                        then e.s || jsonb_build_object('status', 'picked_up', 'picked_up_at', now(), 'notes', p_notes)
                        else e.s end order by e.idx)
    into v_stops from jsonb_array_elements(v_assign.grouped_stops) with ordinality as e(s, idx);
  update delivery_assignments set grouped_stops = v_stops where delivery_group_id = v_group;
  update delivery_assignments set pickup_confirmed_by_seller = true, pickup_confirmed_at = now(), updated_at = now()
   where id = v_stop_assign.id;
  update orders set status = 'in_transit', updated_at = now() where id = v_order.id;

  perform fn_group_recompute(v_group);

  select group_total_stops, group_completed_stops into v_active, v_picked from delivery_assignments where id = p_assignment_id;
  return jsonb_build_object('success', true, 'stop_index', p_stop_index, 'completed_stops', v_picked,
    'total_stops', v_active, 'all_completed', v_picked >= v_active, 'all_picked_up', v_picked >= v_active,
    'new_status', case when v_picked >= v_active then 'in_transit' else 'picked_up' end);
end $$;

-- 6. Le livreur ne peut pas collecter (boutique fermée, article absent…) --------
create or replace function public.skip_grouped_pickup_stop(
  p_assignment_id uuid, p_seller_id uuid, p_reason text, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_driver uuid; v_assign record; v_order record; v_escrow record; v_buyer record; v_phone text;
  v_active int; v_picked int;
begin
  if p_reason not in ('shop_closed', 'item_missing', 'seller_unreachable', 'item_damaged') then
    return jsonb_build_object('success', false, 'reason', 'invalid_reason');
  end if;
  select id into v_driver from delivery_persons where user_id = auth.uid();
  select * into v_assign from delivery_assignments where id = p_assignment_id;
  if not found or v_driver is null or v_assign.delivery_person_id is distinct from v_driver then
    return jsonb_build_object('success', false, 'reason', 'unauthorized');
  end if;
  if v_assign.delivery_group_id is null then return jsonb_build_object('success', false, 'reason', 'not_grouped'); end if;

  select * into v_order from orders where delivery_group_id = v_assign.delivery_group_id and seller_id = p_seller_id for update;
  if not found then return jsonb_build_object('success', false, 'reason', 'stop_not_found'); end if;
  if v_order.status not in ('paid', 'pending') then
    return jsonb_build_object('success', false, 'reason', 'invalid_status', 'current_status', v_order.status);
  end if;

  select * into v_escrow from escrow_transactions where order_id = v_order.id and status in ('funded', 'held') limit 1;
  if v_escrow.id is not null then
    select * into v_buyer from users where id = v_order.buyer_id;
    v_phone := coalesce(nullif(v_buyer.payout_number, ''), nullif(v_buyer.phone, ''));
    if v_phone is not null then
      insert into payouts (user_id, escrow_id, amount, recipient_phone, withdraw_mode, type, status, scheduled_for, idempotency_key)
      values (v_order.buyer_id, v_escrow.id, v_escrow.total_amount, v_phone,
              coalesce(nullif(v_buyer.payout_network, ''), 'orange-money-ci'), 'refund', 'pending', now(),
              'payout_' || v_order.id || '_pickup_failed')
      on conflict do nothing;
    end if;
    update escrow_transactions set status = 'refunded', refunded_at = now(), updated_at = now() where id = v_escrow.id;
  end if;

  perform set_config('app.OrderUpdateAuthorized', 'true', true);
  perform set_config('app.bypass_user_protection', 'on', true);
  update delivery_assignments set dispute_reason = 'pickup_failed: ' || p_reason || coalesce(' · ' || nullif(trim(p_notes), ''), ''), updated_at = now()
   where order_id = v_order.id;
  update orders set status = 'cancelled', cancel_reason = 'pickup_failed:' || p_reason, updated_at = now() where id = v_order.id;
  update users set seller_missed_pickups = seller_missed_pickups + 1 where id = p_seller_id;

  select group_total_stops, group_completed_stops into v_active, v_picked from delivery_assignments where id = p_assignment_id;
  return jsonb_build_object('success', true, 'refunded', v_escrow.id is not null,
    'completed_stops', v_picked, 'total_stops', v_active, 'all_completed', v_active > 0 and v_picked >= v_active,
    'run_cancelled', v_active = 0);
end $$;
revoke execute on function public.skip_grouped_pickup_stop(uuid, uuid, text, text) from public, anon;
grant execute on function public.skip_grouped_pickup_stop(uuid, uuid, text, text) to authenticated;

-- 7. Remise au client : seulement ce qui a été collecté, refus partiel possible --
drop function if exists public.verify_delivery(uuid, text, text, double precision, double precision);
create or replace function public.verify_delivery(
  p_assignment_id uuid, p_otp text, p_photo_url text default null,
  p_gps_lat double precision default null, p_gps_lng double precision default null,
  p_refused_order_ids uuid[] default null, p_refusal_reason text default null)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare
  assignment record; order_record record; v_group uuid; v_targets uuid[]; v_refused uuid[];
  v_requires_otp boolean; v_attempts int; distance_m numeric; v_id uuid; v_o record;
  v_tx uuid; v_seller_amount int; v_delivered int := 0; v_refused_n int := 0; v_online_escrow uuid;
  v_run record; v_driver_user uuid; v_driver_phone text; v_driver_net text; v_returns jsonb := '[]'::jsonb;
begin
  select * into assignment from delivery_assignments where id = p_assignment_id;
  if not found then return json_build_object('success', false, 'reason', 'assignment_not_found'); end if;
  if not (exists (select 1 from delivery_persons dp where dp.id = assignment.delivery_person_id and dp.user_id = auth.uid()) or is_admin_or_service_role()) then
    return json_build_object('success', false, 'reason', 'unauthorized');
  end if;
  select * into order_record from orders where id = assignment.order_id;
  if not found then return json_build_object('success', false, 'reason', 'order_not_found'); end if;

  v_group := assignment.delivery_group_id;
  if v_group is null then
    if order_record.status not in ('in_transit', 'picked_up') then
      return json_build_object('success', false, 'reason', 'invalid_order_status');
    end if;
    v_targets := array[order_record.id];
  else
    if exists (select 1 from orders where delivery_group_id = v_group and status in ('paid', 'pending')) then
      return json_build_object('success', false, 'reason', 'stops_pending',
        'message', 'Il reste des boutiques à collecter. Collectez-les ou signalez le problème.');
    end if;
    select array_agg(id) into v_targets from orders where delivery_group_id = v_group and status in ('in_transit', 'picked_up');
    if v_targets is null then return json_build_object('success', false, 'reason', 'invalid_order_status'); end if;
  end if;

  select coalesce(array_agg(x), '{}') into v_refused from unnest(coalesce(p_refused_order_ids, '{}')) x where x = any(v_targets);
  if cardinality(v_refused) > 0 and cardinality(v_refused) = cardinality(v_targets) then
    return json_build_object('success', false, 'reason', 'all_refused',
      'message', 'Le client refuse tout : utilisez « Le client refuse la commande ».');
  end if;
  if cardinality(v_refused) > 0 and coalesce(trim(p_refusal_reason), '') = '' then
    return json_build_object('success', false, 'reason', 'reason_required');
  end if;

  v_requires_otp := coalesce(assignment.is_express, false)
    or exists (select 1 from orders where id = any(v_targets) and coalesce(payment_method, 'online') not in ('cod', 'cash', 'cash_at_shop'));
  if v_requires_otp and coalesce(assignment.delivery_otp, '') <> coalesce(trim(p_otp), '') then
    v_attempts := coalesce(assignment.delivery_otp_attempts, 0) + 1;
    update delivery_assignments set delivery_otp_attempts = v_attempts, updated_at = now() where id = p_assignment_id;
    if v_attempts >= 5 then
      update delivery_assignments set status = 'disputed', disputed_at = now(), dispute_reason = 'too_many_otp_attempts', updated_at = now()
       where id = p_assignment_id;
      return json_build_object('success', false, 'reason', 'too_many_attempts', 'status', 'disputed');
    end if;
    return json_build_object('success', false, 'reason', 'invalid_otp', 'attempts', v_attempts, 'max_attempts', 5);
  end if;

  distance_m := case when order_record.delivery_lat is null or order_record.delivery_lng is null or p_gps_lat is null or p_gps_lng is null then null
    else calculate_distance(p_gps_lat::numeric, p_gps_lng::numeric, order_record.delivery_lat::numeric, order_record.delivery_lng::numeric) end;

  perform set_config('app.OrderUpdateAuthorized', 'true', true);

  foreach v_id in array v_targets loop
    select o.*, da.id as assign_id, da.delivery_person_id as dp_id into v_o
      from orders o join delivery_assignments da on da.order_id = o.id where o.id = v_id;
    select id, seller_amount into v_tx, v_seller_amount from escrow_transactions
     where order_id = v_id and status in ('funded', 'held') limit 1;

    if v_id = any(v_refused) then
      v_refused_n := v_refused_n + 1;
      v_returns := v_returns || jsonb_build_object('order_id', v_id, 'seller_id', v_o.seller_id,
        'shop_name', coalesce((select coalesce(shop_name, full_name) from users where id = v_o.seller_id), 'Boutique'));
      if v_tx is not null then
        update delivery_assignments set status = 'disputed', disputed_at = now(), return_to_seller = true,
               dispute_reason = 'refused_at_door: ' || trim(p_refusal_reason), updated_at = now() where id = v_o.assign_id;
        update orders set status = 'disputed', updated_at = now() where id = v_id;
      else
        update delivery_assignments set return_to_seller = true, dispute_reason = 'refused_at_door: ' || trim(p_refusal_reason), updated_at = now()
         where id = v_o.assign_id;
        update orders set status = 'cancelled', cancel_reason = 'refused_at_door:' || trim(p_refusal_reason), updated_at = now() where id = v_id;
      end if;
      perform fn_notify_user(v_o.seller_id, 'order', 'Article refusé à la livraison',
        trim(p_refusal_reason) || '. Le livreur vous le rapporte.', '/order/' || v_id, jsonb_build_object('order_id', v_id), true);
    else
      v_delivered := v_delivered + 1;
      update delivery_assignments
         set status = 'delivered', delivery_photo_url = p_photo_url,
             delivery_gps = case when p_gps_lat is not null then json_build_object('lat', p_gps_lat, 'lng', p_gps_lng) else null end,
             delivery_gps_distance_m = distance_m, delivered_at = now(), buyer_confirmed_at = now(), updated_at = now()
       where id = v_o.assign_id;
      update orders set status = 'delivered', updated_at = now() where id = v_id;
      if v_tx is not null and coalesce(v_o.payment_method, 'online') = 'online' then
        v_online_escrow := coalesce(v_online_escrow, v_tx);
        perform create_seller_payout(v_id, v_tx, v_o.seller_id, v_seller_amount);
        perform create_delivery_payout(v_id, v_tx, v_o.dp_id, v_o.delivery_fee);
      end if;
    end if;
  end loop;

  if v_group is not null then
    select * into v_run from delivery_group_runs where id = v_group;
    -- Complément livreur quand la boutique qui portait les frais pleins a disparu.
    if coalesce(v_run.driver_topup, 0) > 0 and not v_run.driver_topup_paid and v_online_escrow is not null then
      select dp.user_id, coalesce(dp.payout_number, dp.phone), dp.payout_network into v_driver_user, v_driver_phone, v_driver_net
        from delivery_persons dp where dp.id = assignment.delivery_person_id;
      if v_driver_user is not null and v_driver_phone is not null then
        insert into payouts (user_id, escrow_id, amount, recipient_phone, withdraw_mode, type, status, scheduled_for, idempotency_key, delivery_assignment_id)
        values (v_driver_user, v_online_escrow, v_run.driver_topup - round(v_run.driver_topup * 0.10), v_driver_phone,
                coalesce(v_driver_net, 'wave-ci'), 'delivery', 'pending', now(), 'payout_group_' || v_group || '_topup', p_assignment_id)
        on conflict do nothing;
        update delivery_group_runs set driver_topup_paid = true where id = v_group;
      end if;
    end if;
    update delivery_group_runs
       set status = case when exists (select 1 from orders where delivery_group_id = v_group and status not in ('delivered', 'completed'))
                         then 'partially_delivered' else 'delivered' end,
           updated_at = now()
     where id = v_group;
  end if;

  return json_build_object('success', true, 'status', 'delivered', 'distance_m', distance_m,
    'delivered', v_delivered, 'refused', v_refused_n, 'returns', v_returns);
end $$;
revoke execute on function public.verify_delivery(uuid, text, text, double precision, double precision, uuid[], text) from public, anon;
grant execute on function public.verify_delivery(uuid, text, text, double precision, double precision, uuid[], text) to authenticated;

-- 8. Le vendeur confirme avoir récupéré un article rapporté ---------------------
create or replace function public.confirm_item_returned(p_order_id uuid)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from orders where id = p_order_id and seller_id = auth.uid()) then
    return json_build_object('success', false, 'reason', 'unauthorized');
  end if;
  update delivery_assignments set return_confirmed_at = now(), updated_at = now()
   where order_id = p_order_id and return_to_seller and return_confirmed_at is null;
  return json_build_object('success', true);
end $$;
revoke execute on function public.confirm_item_returned(uuid) from public, anon;
grant execute on function public.confirm_item_returned(uuid) to authenticated;

-- 9. Ajustements ciblés de fonctions existantes ---------------------------------
create or replace function pg_temp.patch_fn(p_sig text, p_old text, p_new text)
returns void language plpgsql as $$
declare d text; n text;
begin
  d := pg_get_functiondef(p_sig::regprocedure);
  if position(p_new in d) > 0 then return; end if;
  n := replace(d, p_old, p_new);
  if n = d then raise exception 'patch %: texte introuvable', p_sig; end if;
  execute n;
end $$;

-- Dans une tournée, le statut de course est commun : on se fie au statut de la commande.
select pg_temp.patch_fn('public.cancel_order_buyer(uuid)',
  'IF v_delivery.status IN (''picked_up'', ''in_transit'', ''delivered'', ''auto_released'') THEN',
  'IF v_delivery.delivery_group_id IS NULL AND v_delivery.status IN (''picked_up'', ''in_transit'', ''delivered'', ''auto_released'') THEN');
select pg_temp.patch_fn('public.cancel_order_unavailable(uuid)',
  'IF FOUND AND v_delivery.status IN (''picked_up'', ''in_transit'', ''delivered'', ''auto_released'') THEN',
  'IF FOUND AND v_delivery.delivery_group_id IS NULL AND v_delivery.status IN (''picked_up'', ''in_transit'', ''delivered'', ''auto_released'') THEN');
-- Accepter une tournée ne ressuscite pas une boutique annulée.
select pg_temp.patch_fn('public.accept_delivery_assignment(uuid, uuid)',
  'WHERE delivery_group_id = v_group_id AND id <> p_assignment_id AND delivery_person_id IS NULL;',
  'WHERE delivery_group_id = v_group_id AND id <> p_assignment_id AND delivery_person_id IS NULL AND status NOT IN (''cancelled'', ''delivered'', ''disputed'');');
-- Un vendeur d'une tournée déjà acceptée peut encore confirmer qu'il a l'article.
select pg_temp.patch_fn('public.confirm_seller_availability(uuid)',
  '-- Permettre la confirmation si en attente',
  'IF assignment_record.delivery_group_id IS NOT NULL AND assignment_record.status IN (''accepted'', ''picked_up'', ''in_transit'') THEN
    UPDATE public.delivery_assignments SET pickup_confirmed_by_seller = true, pickup_confirmed_at = COALESCE(pickup_confirmed_at, now()) WHERE id = assignment_record.id;
    RETURN json_build_object(''success'', true);
  END IF;

  -- Permettre la confirmation si en attente');

-- 10. Refus total en espèces : toute la tournée, une seule pénalité --------------
create or replace function public.report_cod_delivery_refusal(
  p_order_id uuid, p_reason text, p_notes text default null, p_proof_photo_url text default null)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_caller_id uuid := auth.uid(); v_order record; v_assignment record; v_dp_id uuid;
  v_is_authorized boolean := false; v_targets uuid[]; v_id uuid; v_o record;
  v_new_refused_count integer; v_new_delivered_count integer; v_new_score numeric;
  v_blocked_until timestamptz := null; v_is_blocked boolean := false;
begin
  if v_caller_id is null then return json_build_object('success', false, 'reason', 'not_authenticated'); end if;
  select * into v_order from orders where id = p_order_id;
  if not found then return json_build_object('success', false, 'reason', 'order_not_found'); end if;
  if coalesce(v_order.payment_method, '') not in ('cod', 'cash', 'cash_at_shop') then
    return json_build_object('success', false, 'reason', 'not_a_cod_order',
      'message', 'Cette action ne s''applique qu''aux commandes payées à la livraison.');
  end if;
  if v_order.status in ('delivered', 'completed', 'cancelled') then
    return json_build_object('success', false, 'reason', 'invalid_status', 'message', 'Cette commande est déjà clôturée ou livrée.');
  end if;

  select * into v_assignment from delivery_assignments where order_id = p_order_id limit 1;
  if found and v_assignment.delivery_person_id is not null then
    select id into v_dp_id from delivery_persons where id = v_assignment.delivery_person_id and user_id = v_caller_id;
  end if;
  if v_order.seller_id = v_caller_id or v_dp_id is not null
     or exists (select 1 from users where id = v_caller_id and lower(role) in ('admin', 'superadmin', 'moderator')) then
    v_is_authorized := true;
  end if;
  if not v_is_authorized then
    return json_build_object('success', false, 'reason', 'unauthorized',
      'message', 'Seul le livreur assigné ou le vendeur peut signaler un refus de livraison.');
  end if;

  -- Le livreur à la porte : le refus vaut pour tout ce qu'il transporte.
  if v_order.delivery_group_id is not null and v_dp_id is not null then
    select array_agg(id) into v_targets from orders
     where delivery_group_id = v_order.delivery_group_id and status not in ('delivered', 'completed', 'cancelled', 'disputed');
  else
    v_targets := array[p_order_id];
  end if;

  perform set_config('app.OrderUpdateAuthorized', 'true', true);
  perform set_config('app.bypass_user_protection', 'on', true);

  foreach v_id in array v_targets loop
    select * into v_o from orders where id = v_id;
    insert into cod_delivery_incidents (order_id, buyer_id, seller_id, delivery_person_id, reporter_id, refusal_reason, notes, proof_photo_url)
    values (v_id, v_o.buyer_id, v_o.seller_id, v_assignment.delivery_person_id, v_caller_id, p_reason, p_notes, p_proof_photo_url);
    update delivery_assignments
       set status = 'cancelled', dispute_reason = 'cod_refusal: ' || p_reason,
           return_to_seller = (v_o.status in ('in_transit', 'picked_up')), updated_at = now()
     where order_id = v_id;
    update orders set status = 'cancelled', cancel_reason = 'cod_refusal:' || p_reason, updated_at = now() where id = v_id;
  end loop;

  select cod_delivered_count, cod_refused_count into v_new_delivered_count, v_new_refused_count from users where id = v_order.buyer_id;
  v_new_refused_count := coalesce(v_new_refused_count, 0) + 1;
  v_new_delivered_count := coalesce(v_new_delivered_count, 0);
  v_new_score := round((v_new_delivered_count::numeric / greatest(1, v_new_delivered_count + v_new_refused_count)) * 100.0, 1);
  if v_new_refused_count >= 2 then
    v_blocked_until := now() + interval '14 days';
    v_is_blocked := true;
  end if;
  update users
     set cod_refused_count = v_new_refused_count, cod_warning_count = cod_warning_count + 1,
         cod_reliability_score = v_new_score, last_cod_refusal_at = now(),
         cod_blocked_until = coalesce(v_blocked_until, cod_blocked_until)
   where id = v_order.buyer_id;

  return json_build_object('success', true,
    'message', case when v_is_blocked
      then 'Incident enregistré. Le compte acheteur a été suspendu du paiement à la livraison pour récidive.'
      else 'Incident enregistré. Un avertissement Anti-Lapin a été notifié à l''acheteur.' end,
    'orders_cancelled', cardinality(v_targets),
    'new_refused_count', v_new_refused_count, 'new_score', v_new_score,
    'is_blocked', v_is_blocked, 'blocked_until', v_blocked_until);
end $$;

-- 11. Notifications : tournée en route une seule fois, boutique retirée expliquée --
create or replace function public.trg_notify_orders()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_title text; v_item text; v_data jsonb; v_url text; v_shop text; v_refunded boolean; v_left int; v_why text;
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
  if new.status is not distinct from old.status then return null; end if;

  if new.status = 'in_transit' then
    if new.delivery_group_id is null then
      perform fn_notify_user(new.buyer_id, 'order', 'Votre colis est en route', v_item, v_url, v_data);
    elsif not exists (select 1 from orders where delivery_group_id = new.delivery_group_id and status in ('paid', 'pending')) then
      perform fn_notify_user(new.buyer_id, 'order', 'Tout est collecté, le livreur arrive',
        'Vos articles de plusieurs boutiques sont en route', v_url, v_data);
    end if;

  elsif new.status in ('delivered', 'completed') and old.status not in ('delivered', 'completed') then
    perform fn_notify_user(new.buyer_id, 'order_ok', 'Livré. Notez ' || fn_display_name(new.seller_id), v_item, v_url, v_data);
    perform fn_notify_user(new.seller_id, 'order_ok', 'Vente terminée : ' || v_item,
      'Vous recevez ' || fn_fcfa(coalesce(new.product_amount, 0) - coalesce(new.platform_commission, 0)), v_url, v_data);

  elsif new.status = 'cancelled' then
    v_shop := fn_display_name(new.seller_id);
    v_refunded := exists (select 1 from escrow_transactions where order_id = new.id and status = 'refunded');
    select count(*) into v_left from orders
     where delivery_group_id = new.delivery_group_id and id <> new.id and status not in ('cancelled');

    if new.delivery_group_id is not null and v_left > 0 and coalesce(new.cancel_reason, '') not in ('buyer_cancelled')
       and new.cancel_reason not like 'refused_at_door:%' and new.cancel_reason not like 'cod_refusal:%' then
      perform fn_notify_user(new.buyer_id, 'order', v_shop || ' ne pourra pas livrer',
        case when v_refunded then 'Vous êtes remboursé pour cet article. ' else 'Vous ne payez pas cet article. ' end
        || 'Le reste de votre commande arrive normalement.', v_url, v_data);
    else
      perform fn_notify_user(new.buyer_id, 'order', 'Commande annulée',
        v_item || case when v_refunded then ' · remboursement en cours' else '' end, v_url, v_data);
    end if;

    v_why := case
      when new.cancel_reason like 'pickup_failed:shop_closed' then 'Le livreur a trouvé la boutique fermée'
      when new.cancel_reason like 'pickup_failed:item_missing' then 'L''article n''était pas prêt au passage du livreur'
      when new.cancel_reason like 'pickup_failed:seller_unreachable' then 'Le livreur n''a pas pu vous joindre'
      when new.cancel_reason like 'pickup_failed:item_damaged' then 'L''article était abîmé au moment de la collecte'
      when new.cancel_reason like 'refused_at_door:%' then 'Le client a refusé l''article. Le livreur vous le rapporte'
      when new.cancel_reason like 'cod_refusal:%' and old.status = 'in_transit' then 'Le client a refusé la commande. Le livreur vous rapporte le colis'
      else null end;
    if v_why is not null and new.cancel_reason not like 'refused_at_door:%' then
      perform fn_notify_user(new.seller_id, 'order', 'Commande annulée : ' || v_item, v_why || '.', v_url, v_data);
    elsif v_why is null then
      perform fn_notify_user(new.seller_id, 'order', 'Commande annulée', v_item, v_url, v_data);
    end if;
  end if;
  return null;
exception when others then
  raise warning 'trg_notify_orders: %', sqlerrm;
  return null;
end $$;

-- 12. « Le livreur a récupéré votre colis » : pas pour une tournée (statut commun),
--     le client reçoit « Tout est collecté » quand la dernière boutique est passée.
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
  elsif new.status = 'picked_up' and new.delivery_group_id is null then
    perform fn_notify_user(o.buyer_id, 'order', 'Le livreur a récupéré votre colis',
      coalesce(v_title, ''), '/order/' || o.id, v_data);
  end if;
  return null;
exception when others then
  raise warning 'trg_notify_assignments: %', sqlerrm;
  return null;
end $$;

-- Article refusé à la porte (espèces) : message clair pour le client.
select pg_temp.patch_fn('public.trg_notify_orders()',
  '    else
      perform fn_notify_user(new.buyer_id, ''order'', ''Commande annulée'',',
  '    elsif new.cancel_reason like ''refused_at_door:%'' then
      perform fn_notify_user(new.buyer_id, ''order'', ''Article refusé : '' || v_item,
        ''Vous ne le payez pas. Le livreur le rapporte à '' || v_shop || ''.'', v_url, v_data);
    else
      perform fn_notify_user(new.buyer_id, ''order'', ''Commande annulée'',');
