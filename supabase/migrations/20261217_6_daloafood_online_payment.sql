-- DaloaFood : confirmation d'un paiement Mobile Money (appelée par DaloaPay, service_role seulement).
-- La commande existe déjà (food_status = awaiting_payment) et l'escrow pointe dessus.
-- Commande encore en attente : escrow « funded », commande « paid » (le déclencheur prévient le resto).
-- Commande annulée entre-temps (délai dépassé) : on rembourse aussitôt.
CREATE OR REPLACE FUNCTION public.food_confirm_payment(p_escrow_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_escrow record; v_order record; v_buyer record; v_phone text;
BEGIN
  SELECT * INTO v_escrow FROM public.escrow_transactions WHERE id = p_escrow_id FOR UPDATE;
  IF NOT FOUND OR v_escrow.order_id IS NULL THEN RETURN json_build_object('success', false, 'reason', 'escrow_not_found'); END IF;
  IF v_escrow.status <> 'pending' THEN RETURN json_build_object('success', true, 'status', v_escrow.status, 'already', true); END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_escrow.order_id AND order_type = 'food' FOR UPDATE;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'reason', 'order_not_found'); END IF;

  IF v_order.food_status = 'awaiting_payment' AND v_order.status = 'pending' THEN
    UPDATE public.escrow_transactions SET status = 'funded', funded_at = now(), updated_at = now() WHERE id = p_escrow_id;
    UPDATE public.orders SET status = 'paid', updated_at = now() WHERE id = v_order.id;
    RETURN json_build_object('success', true, 'status', 'paid', 'order_id', v_order.id);
  END IF;

  -- Payé trop tard : remboursement.
  SELECT * INTO v_buyer FROM public.users WHERE id = v_order.buyer_id;
  v_phone := COALESCE(NULLIF(v_buyer.payout_number, ''), NULLIF(v_buyer.phone, ''));
  IF v_phone IS NOT NULL THEN
    INSERT INTO public.payouts (user_id, escrow_id, amount, recipient_phone, withdraw_mode, type, status, scheduled_for, idempotency_key)
    VALUES (v_order.buyer_id, p_escrow_id, v_escrow.total_amount, v_phone,
            COALESCE(NULLIF(v_buyer.payout_network, ''), 'orange-money-ci'),
            'refund', 'pending', now(), 'payout_' || v_order.id || '_food_late_payment')
    ON CONFLICT DO NOTHING;
  END IF;
  UPDATE public.escrow_transactions SET status = 'refunded', funded_at = now(), refunded_at = now(), updated_at = now() WHERE id = p_escrow_id;
  PERFORM public.fn_notify_user(v_order.buyer_id, 'order', 'Paiement reçu trop tard',
    'Ta commande avait déjà été annulée. On te rembourse.', '/food/commande/' || v_order.id,
    jsonb_build_object('order_id', v_order.id), true);
  RETURN json_build_object('success', true, 'status', 'refunded', 'order_id', v_order.id);
END $$;

REVOKE EXECUTE ON FUNCTION public.food_confirm_payment(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.food_confirm_payment(uuid) TO service_role;
