import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Lightbulb } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatPrice } from '../../lib/utils';
import { useOrderCount } from '../../contexts/OrderCountContext';
import { usePhase } from '../../contexts/PhaseContext';

interface Props {
  userId: string;
  rating?: number | null;
  soldCount: number;
}

interface Summary {
  available: number;
  escrow: number;
  views: number;
  tip: { id: string; title: string; views: number } | null;
}

const net = (rows: any[] | null) =>
  (rows || []).reduce((s, o) => s + Math.max(0, (o.product_amount || 0) - (o.platform_commission || 0)), 0);
const sum = (rows: any[] | null) => (rows || []).reduce((s, p) => s + (p.amount || 0), 0);

/**
 * Maquettes « Ma boutique » (WebBoutique, MesAnnonces) : ventes à confirmer,
 * argent à retirer, vues, note, puis un conseil sur l'annonce vue mais jamais achetée.
 * Le solde suit le même calcul que payoutService.getSellerBalance de l'app.
 */
export const SellerDashboard: React.FC<Props> = ({ userId, rating, soldCount }) => {
  const navigate = useNavigate();
  const { activeSalesCount } = useOrderCount();
  const { showMonetisation } = usePhase();
  const [data, setData] = useState<Summary | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [delivered, escrow, paid, pending, listings, sold] = await Promise.all([
        supabase.from('orders').select('product_amount, platform_commission').eq('seller_id', userId).eq('payment_method', 'online').in('status', ['delivered', 'completed']),
        supabase.from('orders').select('product_amount, platform_commission').eq('seller_id', userId).eq('payment_method', 'online').in('status', ['paid', 'in_transit']),
        supabase.from('payouts').select('amount').eq('user_id', userId).in('status', ['paid', 'completed']),
        supabase.from('payouts').select('amount').eq('user_id', userId).in('status', ['pending', 'processing']),
        supabase.from('listings').select('id, title, view_count, status').eq('user_id', userId).eq('status', 'active'),
        supabase.from('orders').select('listing_id').eq('seller_id', userId).in('status', ['paid', 'in_transit', 'delivered', 'completed']),
      ]);
      if (cancelled) return;
      const active = (listings.data || []) as { id: string; title: string; view_count: number | null }[];
      const soldIds = new Set(((sold.data || []) as { listing_id: string | null }[]).map((o) => o.listing_id));
      const unsold = active
        .filter((l) => !soldIds.has(l.id) && (l.view_count || 0) >= 30)
        .sort((a, b) => (b.view_count || 0) - (a.view_count || 0))[0];
      setData({
        available: Math.max(0, net(delivered.data) - sum(paid.data) - sum(pending.data)),
        escrow: net(escrow.data),
        views: active.reduce((s, l) => s + (l.view_count || 0), 0),
        tip: unsold ? { id: unsold.id, title: unsold.title, views: unsold.view_count || 0 } : null,
      });
    })().catch(() => !cancelled && setData({ available: 0, escrow: 0, views: 0, tip: null }));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const tile = 'flex min-h-[84px] flex-col justify-center rounded-2xl border border-gray-200 bg-white p-3 text-left';

  return (
    <div className="mt-3 space-y-3">
      {activeSalesCount > 0 && (
        <button
          type="button"
          onClick={() => navigate('/mes-commandes?tab=ventes')}
          className="flex w-full items-center gap-3 rounded-2xl bg-[#FF9800] p-4 text-left text-white"
        >
          <span className="flex-1">
            <span className="block text-[15px] font-bold">
              {activeSalesCount} vente{activeSalesCount > 1 ? 's' : ''} à confirmer
            </span>
            <span className="block text-[13px] opacity-90">Répondez vite, l’acheteur attend</span>
          </span>
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={!showMonetisation}
          onClick={() => navigate('/mes-paiements')}
          className={tile}
        >
          <span className="text-xs text-gray-500">À retirer</span>
          <span className="truncate text-lg font-extrabold tabular-nums text-gray-900">{data ? formatPrice(data.available) : '…'}</span>
          {data && data.escrow > 0 && (
            <span className="truncate text-[11px] font-semibold text-emerald-700">+ {formatPrice(data.escrow)} sous séquestre</span>
          )}
        </button>
        <div className={tile}>
          <span className="text-xs text-gray-500">Vues</span>
          <span className="text-lg font-extrabold tabular-nums text-gray-900">{data ? data.views.toLocaleString('fr-FR') : '…'}</span>
          <span className="text-[11px] text-gray-500">annonces en ligne</span>
        </div>
        <div className={tile}>
          <span className="text-xs text-gray-500">Note</span>
          <span className="text-lg font-extrabold tabular-nums text-gray-900">
            {rating && rating > 0 ? rating.toFixed(1).replace('.', ',') : '-'}
          </span>
          <span className="text-[11px] text-gray-500">sur {soldCount} vente{soldCount > 1 ? 's' : ''}</span>
        </div>
      </div>

      {data?.tip && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] p-3.5">
          <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-[#E65100]" />
          <p className="flex-1 text-[13px] text-gray-800">
            « {data.tip.title} » est vu {data.tip.views} fois mais jamais acheté. Ajoutez une photo portée ou baissez un peu le prix.
          </p>
          <button
            type="button"
            onClick={() => navigate(`/create-listing?id=${data.tip!.id}`)}
            className="min-h-[36px] shrink-0 text-sm font-semibold text-[#E65100]"
          >
            Modifier
          </button>
        </div>
      )}
    </div>
  );
};

export default SellerDashboard;
