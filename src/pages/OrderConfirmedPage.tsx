import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Bell, CheckCircle2, Package, Store, Truck, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useSupabase } from '../hooks/useSupabase';
import { usePageTitle } from '../hooks/usePageTitle';
import { formatPrice } from '../lib/utils';
import { getPermissionState, isPushSupported, subscribeToPush } from '../lib/pushSubscriptionClient';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { motion } from 'framer-motion';
import { ConfettiBurst } from '../components/ui/ConfettiBurst';
import { haptic } from '../lib/haptics';
import { isFestiveSeason, festiveGreeting } from '../lib/season';

interface ConfirmedOrderRow {
  id: string;
  total_amount: number;
  delivery_fee: number | null;
  payment_method: string | null;
  delivery_mode: string | null;
  delivery_address: string | null;
  status: string;
  created_at: string;
  listing?: {
    id: string;
    title: string;
    price: number;
    photos: string[] | null;
  } | null;
  seller?: {
    id: string;
    full_name: string | null;
    shop_name: string | null;
    district: string | null;
    phone: string | null;
  } | null;
}

const OrderConfirmedPage: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { user } = useSupabase();
  usePageTitle('Commande confirmée');

  const [order, setOrder] = useState<ConfirmedOrderRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifOn, setNotifOn] = useState(false);

  useEffect(() => {
    if (!orderId || !user?.id) {
      setLoading(false);
      return;
    }

    let mounted = true;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('orders')
          .select(
            'id, total_amount, delivery_fee, payment_method, delivery_mode, delivery_address, status, created_at, listing:listings(id, title, price, photos), seller:users!orders_seller_id_fkey(id, full_name, shop_name, district, phone)'
          )
          .eq('id', orderId)
          .maybeSingle();

        if (mounted && !error && data) {
          setOrder(data as unknown as ConfirmedOrderRow);
        }
      } catch (err) {
        console.warn('OrderConfirmedPage load warning:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [orderId, user?.id]);

  // Petit moment de célébration, une seule fois, quand la page s'affiche.
  useEffect(() => {
    if (!loading) haptic('success');
  }, [loading]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50/70">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  const shortRef = orderId ? orderId.slice(0, 8).toUpperCase() : '--------';
  const isPickup = order?.delivery_mode === 'pickup' || order?.payment_method === 'cash_at_shop';
  const sellerDisplayName = order?.seller?.shop_name || order?.seller?.full_name || 'Vendeur DaloaMarket';
  const photoUrl = order?.listing?.photos?.[0] || '';

  const isCash = order?.payment_method === 'cod' || order?.payment_method === 'cash_at_shop';
  const canAskNotif = Boolean(user) && isPushSupported() && getPermissionState() === 'default' && !notifOn;
  const askNotif = async () => {
    if (!user) return;
    const sub = await subscribeToPush(user.id).catch(() => null);
    setNotifOn(Boolean(sub));
  };

  // Maquette « Commande envoyée », mêmes textes que l'app (OrderSentView).
  return (
    <div className="min-h-screen bg-[#F8F9FA] px-4 py-8">
      <div className="mx-auto max-w-md space-y-4">
        <div className="text-center">
          <div className="relative mx-auto h-20 w-20">
            <ConfettiBurst />
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 14 }}
              className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-600 text-white"
            >
              <CheckCircle2 className="h-10 w-10" />
            </motion.div>
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-gray-900">{isPickup ? 'Réservation envoyée' : 'Commande envoyée'}</h1>
          <p className="mt-1 text-[15px] text-gray-700">
            {sellerDisplayName} confirme que tout est dispo, en général en moins de 15 min. On vous prévient.
          </p>
          {isFestiveSeason() && (
            <p className="mt-1 text-[13px] font-semibold text-[#E65100]">{festiveGreeting()} de toute l’équipe DaloaMarket</p>
          )}
        </div>

        {order && (
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <p className="text-[13px] text-gray-500">
              {isCash
                ? isPickup ? 'À payer sur place, au retrait' : 'À payer en espèces à la livraison'
                : 'Payé par Mobile Money, bloqué jusqu’à la remise'}
            </p>
            <p className="text-2xl font-black tabular-nums text-gray-900">{formatPrice(order.total_amount)}</p>
            <div className="mt-3 flex items-center gap-3 border-t border-gray-100 pt-3">
              <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                {photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover" /> : <Package className="m-3.5 h-5 w-5 text-gray-400" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-gray-900">{order.listing?.title || 'Article commandé'}</span>
                <span className="block truncate text-xs text-gray-500">
                  {isPickup ? `Retrait chez ${sellerDisplayName}${order.seller?.district ? `, ${order.seller.district}` : ''}` : order.delivery_address || 'Daloa'}
                  {' · '}#{shortRef}
                </span>
              </span>
              {isPickup ? <Store className="h-4 w-4 text-gray-400" /> : <Truck className="h-4 w-4 text-gray-400" />}
            </div>
          </div>
        )}

        {(canAskNotif || notifOn) && (
          <div className="flex items-center gap-3 rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] p-3.5">
            <Bell className="h-5 w-5 shrink-0 text-[#E65100]" />
            <p className="flex-1 text-[13px] text-gray-800">
              {notifOn ? 'Notifications activées. On vous prévient à chaque étape.' : 'Activez les notifications pour savoir quand le livreur part.'}
            </p>
            {!notifOn && (
              <button type="button" onClick={askNotif} className="h-10 shrink-0 rounded-xl bg-[#FF9800] px-3.5 text-sm font-bold text-white">
                Activer
              </button>
            )}
          </div>
        )}

        <div className="space-y-2.5">
          {orderId && (
            <button
              type="button"
              onClick={() => navigate(`/suivi/${orderId}`)}
              className="flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FF9800] text-base font-bold text-white hover:bg-[#FB8C00]"
            >
              Suivre ma commande <ArrowRight className="h-4 w-4" />
            </button>
          )}
          <Link to="/" className="flex h-[52px] w-full items-center justify-center rounded-2xl border border-gray-200 bg-white text-[15px] font-semibold text-gray-900 hover:bg-gray-50">
            Continuer mes achats
          </Link>
        </div>
      </div>
    </div>
  );
};

export default OrderConfirmedPage;
