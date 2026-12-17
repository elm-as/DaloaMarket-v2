-- Commandes DaloaMarket que le vendeur ne confirme pas :
-- relance du vendeur à 30 min, annulation à 2 h (remboursement si payé en ligne).
CREATE OR REPLACE FUNCTION public.expire_unconfirmed_orders()
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  r record; v_esc record; v_buyer record; v_paid boolean;
  v_nudged int := 0; v_cancelled int := 0;
BEGIN
  -- 1. Relance à 30 min (une seule fois par commande)
  FOR r IN
    SELECT o.id, o.seller_id, l.title, b.full_name AS buyer
      FROM orders o
      JOIN delivery_assignments da ON da.order_id = o.id AND da.status = 'pending_seller_confirmation'
      LEFT JOIN listings l ON l.id = o.listing_id
      LEFT JOIN users b ON b.id = o.buyer_id
     WHERE COALESCE(o.order_type, 'marketplace') = 'marketplace'
       AND o.status IN ('pending', 'paid')
       AND o.created_at < now() - interval '30 minutes'
       AND o.created_at > now() - interval '2 hours'
       AND NOT EXISTS (SELECT 1 FROM user_notifications n WHERE n.user_id = o.seller_id AND n.data->>'nudge' = 'seller_confirm' AND n.data->>'order_id' = o.id::text)
  LOOP
    PERFORM fn_notify_user(r.seller_id, 'order',
      COALESCE(r.buyer, 'Ton client') || ' attend ta réponse',
      'Confirme ou refuse « ' || COALESCE(r.title, 'ta commande') || ' ». Sans réponse dans 1 h 30, la commande sera annulée.',
      '/order/' || r.id,
      jsonb_build_object('order_id', r.id, 'orderId', r.id, 'nudge', 'seller_confirm'), true);
    v_nudged := v_nudged + 1;
  END LOOP;

  -- 2. Annulation à 2 h
  FOR r IN
    SELECT o.*, l.title
      FROM orders o
      JOIN delivery_assignments da ON da.order_id = o.id AND da.status = 'pending_seller_confirmation'
      LEFT JOIN listings l ON l.id = o.listing_id
     WHERE COALESCE(o.order_type, 'marketplace') = 'marketplace'
       AND o.status IN ('pending', 'paid')
       AND o.created_at < now() - interval '2 hours'
     FOR UPDATE OF o SKIP LOCKED
  LOOP
    -- Remboursement si payé en ligne
    SELECT * INTO v_esc FROM escrow_transactions WHERE order_id = r.id AND status IN ('funded', 'held') LIMIT 1;
    v_paid := FOUND;
    IF v_paid THEN
      SELECT * INTO v_buyer FROM users WHERE id = r.buyer_id;
      IF COALESCE(NULLIF(v_buyer.payout_number, ''), NULLIF(v_buyer.phone, '')) IS NOT NULL THEN
        INSERT INTO payouts (user_id, escrow_id, amount, recipient_phone, withdraw_mode, type, status, scheduled_for, idempotency_key)
        VALUES (r.buyer_id, v_esc.id, v_esc.total_amount,
                COALESCE(NULLIF(v_buyer.payout_number, ''), NULLIF(v_buyer.phone, '')),
                COALESCE(NULLIF(v_buyer.payout_network, ''), 'orange-money-ci'),
                'refund', 'pending', now(), 'payout_' || r.id || '_seller_timeout')
        ON CONFLICT DO NOTHING;
      END IF;
      UPDATE escrow_transactions SET status = 'refunded', refunded_at = now(), updated_at = now() WHERE id = v_esc.id;
    END IF;

    UPDATE orders SET status = 'cancelled', cancel_reason = 'seller_timeout', updated_at = now() WHERE id = r.id;
    UPDATE delivery_assignments SET status = 'cancelled', updated_at = now() WHERE order_id = r.id AND status = 'pending_seller_confirmation';

    -- Acheteur et vendeur sont prévenus par le trigger d'annulation existant.
    v_cancelled := v_cancelled + 1;
  END LOOP;

  RETURN json_build_object('nudged', v_nudged, 'cancelled', v_cancelled);
END $$;
REVOKE EXECUTE ON FUNCTION public.expire_unconfirmed_orders() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('expire-unconfirmed-orders') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'expire-unconfirmed-orders');
SELECT cron.schedule('expire-unconfirmed-orders', '*/5 * * * *', 'SELECT public.expire_unconfirmed_orders()');
