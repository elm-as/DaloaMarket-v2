import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bike, ChevronRight, Package, Store } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useSupabase } from '../../hooks/useSupabase';
import { useOrderCount } from '../../contexts/OrderCountContext';
import { getTimelineProgress } from '../delivery/OrderStatusTimeline';
import type { Order } from '../../types/order';

const ACTIVE = ['pending', 'paid', 'funded', 'in_transit'];

/**
 * Carte « commande en cours » (maquette Accueil) : l'achat qui avance,
 * sinon les ventes à préparer. Rien quand il n'y a rien à suivre.
 */
export const HomeActiveOrderCard: React.FC = () => {
  const { user } = useSupabase();
  const { activeSalesCount } = useOrderCount();
  const [order, setOrder] = useState<(Order & { seller?: { shop_name?: string | null; full_name?: string | null } | null }) | null>(null);

  useEffect(() => {
    if (!user?.id) {
      setOrder(null);
      return;
    }
    let active = true;
    supabase
      .from('orders')
      .select('*, seller:seller_id(shop_name, full_name), delivery_assignment:delivery_assignments(*)')
      .eq('buyer_id', user.id)
      .in('status', ACTIVE)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        const o = data as any;
        // Une commande « pending » payée en ligne n'est pas encore lancée : on ne la montre pas.
        if (o && o.status === 'pending' && !['cod', 'cash_at_shop'].includes(o.payment_method)) setOrder(null);
        else setOrder(o);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  if (order) {
    const sellerName = order.seller?.shop_name || order.seller?.full_name?.split(' ')[0] || 'le vendeur';
    const isPickup = order.delivery_mode === 'pickup' || order.delivery_mode === 'pickup_point';
    const onTheWay = order.status === 'in_transit';
    const title = onTheWay && !isPickup ? 'Votre colis est en route' : getTimelineProgress(order, 'buyer').label;
    const Icon = isPickup ? Store : onTheWay ? Bike : Package;
    return (
      <Link
        to={`/suivi/${order.id}`}
        className="flex items-center gap-3 rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] px-3.5 py-3 active:scale-[0.99]"
        aria-label={`${title}. Suivre la commande`}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FF9800] text-white">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold text-gray-900">{title}</span>
          <span className="block truncate text-xs text-gray-500">Commande de {sellerName} · Suivre</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-[#E65100]" />
      </Link>
    );
  }

  if (activeSalesCount > 0) {
    return (
      <Link
        to="/mes-commandes"
        className="flex items-center gap-3 rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] px-3.5 py-3 active:scale-[0.99]"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FF9800] text-white">
          <Package className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold text-gray-900">
            {activeSalesCount > 1 ? `${activeSalesCount} ventes à préparer` : 'Une vente à préparer'}
          </span>
          <span className="block truncate text-xs text-gray-500">Confirmez vite : l’acheteur attend · Voir</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-[#E65100]" />
      </Link>
    );
  }

  return null;
};
