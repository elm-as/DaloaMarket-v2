import React, { useState, useEffect, useCallback } from 'react';
import { getTimelineProgress } from '../components/delivery/OrderStatusTimeline';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Package,
  ShoppingBag,
  ChevronRight,
  Clock,
  Truck,
  CheckCircle2,
  XCircle,
  Store,
  Sparkles,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useSupabase } from '../hooks/useSupabase';
import { usePageTitle } from '../hooks/usePageTitle';
import { formatPrice, formatDate, cn } from '../lib/utils';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { isDisplayablePhotoUrl } from '../lib/availability';
import { PendingOrderBanner } from '../components/payment/PendingOrderBanner';

interface Order {
  id: string;
  buyer_id: string;
  seller_id: string;
  listing_id: string;
  listing_title?: string;
  total_amount: number;
  product_amount: number;
  delivery_fee?: number;
  delivery_mode?: string;
  payment_method?: string;
  status: string;
  created_at: string;
  variant_id?: string | null;
  variant_label?: string | null;
  unit_price?: number | null;
  quantity?: number;
  listing?: {
    title: string;
    photos: string[];
  };
}

type TabKey = 'achats' | 'ventes';

const TAB_FILTERS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: 'achats', label: 'Mes achats', icon: <ShoppingBag className="w-4 h-4" /> },
  { key: 'ventes', label: 'Mes ventes', icon: <Package className="w-4 h-4" /> },
];

const MesCommandesPage: React.FC = () => {
  usePageTitle('Mes commandes');
  const navigate = useNavigate();
  const { user } = useSupabase();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // ?tab=ventes ouvre directement les ventes (depuis « Ma boutique »).
  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    new URLSearchParams(window.location.search).get('tab') === 'ventes' ? 'ventes' : 'achats'
  );

  const fetchOrders = useCallback(async () => {
    if (!user) return;

    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('orders')
        .select(`
          *,
          listing:listings (
            title,
            photos
          ),
          seller:seller_id ( shop_name, full_name ),
          delivery_assignment:delivery_assignments ( status, pickup_confirmed_by_seller, pickup_confirmed_at, delivered_at )
        `)
        .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;
      setOrders((data || []) as Order[]);
    } catch (err) {
      console.error('Error fetching orders:', err);
      setError('Impossible de charger vos commandes.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const filteredOrders = orders.filter((order) => {
    if (activeTab === 'achats') return order.buyer_id === user?.id;
    if (order.seller_id !== user?.id) return false;
    if (order.status !== 'pending') return true;
    return order.payment_method === 'cod' || order.payment_method === 'cash_at_shop';
  });

  // Compteurs actifs
  const activePurchasesCount = orders.filter((o) =>
    o.buyer_id === user?.id && (
      ['paid', 'funded', 'in_transit'].includes(o.status) ||
      (o.status === 'pending' && ['cash_at_shop', 'cod'].includes(o.payment_method || ''))
    )
  ).length;

  const activeSalesCount = orders.filter((o) =>
    o.seller_id === user?.id && (
      ['paid', 'funded', 'in_transit'].includes(o.status) ||
      (o.status === 'pending' && ['cash_at_shop', 'cod'].includes(o.payment_method || ''))
    )
  ).length;

  const renderHeader = () => (
    <div className="relative z-20 bg-gradient-to-br from-orange-500 to-amber-600 rounded-b-[32px] shadow-lg overflow-hidden">
      <div className="absolute -top-12 -right-10 w-36 h-36 rounded-full bg-white/10" />
      <div className="absolute -bottom-14 -left-10 w-32 h-32 rounded-full bg-white/10" />
      
      <div className="relative px-4 pt-5 pb-11 max-w-2xl lg:max-w-4xl mx-auto">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="w-10 h-10 inline-flex items-center justify-center rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 transition-all text-white"
            aria-label="Retour"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="flex-1">
            <h1 className="text-xl font-extrabold tracking-tight text-white leading-tight">Mes commandes</h1>
            <p className="text-xs font-medium text-orange-100">Suivi en direct de vos achats & ventes à Daloa</p>
          </div>
        </div>
      </div>

      {/* ── Tabs sélecteurs intégrés ── */}
      {!loading && !error && (
        <div className="relative px-4 -mt-6 pb-3 max-w-2xl lg:max-w-4xl mx-auto">
          <div className="flex bg-white rounded-2xl p-1 gap-1 shadow-md shadow-gray-200/50 border border-gray-100">
            {TAB_FILTERS.map((tab) => {
              const count = tab.key === 'achats' ? activePurchasesCount : activeSalesCount;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'flex-1 flex items-center justify-center gap-2 h-10 rounded-xl text-xs font-bold transition-all duration-200 active:scale-95',
                    isActive
                      ? 'bg-gradient-to-r from-orange-500 to-amber-600 text-white font-extrabold shadow-sm'
                      : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'
                  )}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {count > 0 && (
                    <span
                      className={cn(
                        'min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center',
                        isActive
                          ? 'bg-white text-orange-600 shadow-2xs'
                          : 'bg-orange-500 text-white'
                      )}
                    >
                      {count > 99 ? '99+' : count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50/70">
        {renderHeader()}
        <div className="min-h-[50vh] flex items-center justify-center">
          <LoadingSpinner size="lg" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50/70">
        {renderHeader()}
        <div className="max-w-md mx-auto px-4 pt-10">
          <ErrorState message={error} onRetry={fetchOrders} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50/70 pb-32">
      {renderHeader()}

      <div className="px-4 py-4 max-w-2xl lg:max-w-4xl mx-auto">
        {activeTab === 'achats' && (
          <PendingOrderBanner onOrderResolved={fetchOrders} className="mb-4" />
        )}

        {filteredOrders.length === 0 ? (
          <div className="pt-8">
            <EmptyState
              icon={
                activeTab === 'achats' ? (
                  <ShoppingBag className="w-12 h-12 text-orange-400 opacity-60" />
                ) : (
                  <Package className="w-12 h-12 text-orange-400 opacity-60" />
                )
              }
              title={activeTab === 'achats' ? 'Aucun achat pour le moment' : 'Aucune vente reçue'}
              description={
                activeTab === 'achats'
                  ? "Explorez le catalogue de DaloaMarket pour passer votre première commande !"
                  : "Partagez votre lien de boutique sur WhatsApp pour recevoir vos premières commandes."
              }
            />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Maquette Commandes : en cours (une phrase + une barre), puis terminées */}
            {(() => {
              const isOver = (o: Order) => ['delivered', 'completed', 'cancelled', 'refunded'].includes(o.status);
              const live = filteredOrders.filter((o) => !isOver(o));
              const past = filteredOrders.filter(isOver);
              const role = activeTab === 'achats' ? 'buyer' : 'seller';
              return (
                <>
                  {live.length > 0 && (
                    <section>
                      <p className="mb-2 px-1 text-xs font-bold tracking-wide text-gray-500">EN COURS</p>
                      <div className="space-y-2.5">
                        {live.map((order) => {
                          const progress = getTimelineProgress(order as any, role);
                          const onTheWay = order.status === 'in_transit';
                          const isCod = order.payment_method === 'cod' || order.payment_method === 'cash_at_shop';
                          const shop = (order as any).seller?.shop_name || (order as any).seller?.full_name || null;
                          const title = order.listing?.title || order.listing_title || 'Commande';
                          return (
                            <button
                              key={order.id}
                              type="button"
                              onClick={() => navigate(`/suivi/${order.id}`)}
                              className="flex w-full items-start gap-3 rounded-2xl border border-gray-200 bg-white p-4 text-left hover:border-[#FFE0B2]"
                            >
                              <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', onTheWay ? 'bg-[#FFF4E6] text-[#E65100]' : 'bg-gray-100 text-gray-600')}>
                                {onTheWay ? <Truck className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-[15px] font-bold text-gray-900">{order.status === 'disputed' ? 'Litige en cours' : progress.label}</span>
                                <span className="block truncate text-[13px] text-gray-500">
                                  {[role === 'buyer' ? shop || title : title, `${formatPrice(order.total_amount)} ${isCod ? (role === 'buyer' ? 'à payer' : 'à encaisser') : 'payé'}`].join(' · ')}
                                </span>
                                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-gray-100">
                                  <span className="block h-full rounded-full bg-[#FF9800]" style={{ width: `${Math.max(8, Math.round((progress.done / progress.total) * 100))}%` }} />
                                </span>
                              </span>
                              <ChevronRight className="mt-2.5 h-4 w-4 shrink-0 text-gray-400" />
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {past.length > 0 && (
                    <section>
                      <p className="mb-2 px-1 text-xs font-bold tracking-wide text-gray-500">TERMINÉES</p>
                      <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
                        {past.map((order) => {
                          const title = order.listing?.title || order.listing_title || 'Commande';
                          const photo = order.listing?.photos?.find(isDisplayablePhotoUrl);
                          const delivered = order.status === 'delivered' || order.status === 'completed';
                          const canRebuy = activeTab === 'achats' && delivered && order.listing_id;
                          return (
                            <div key={order.id} className="flex items-center gap-3 px-4 py-3">
                              <button type="button" onClick={() => navigate(`/suivi/${order.id}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                                <span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                                  {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <ShoppingBag className="m-3 h-5 w-5 text-gray-400" />}
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate text-[15px] font-semibold text-gray-900">{title}</span>
                                  <span className="block text-[13px] text-gray-500">
                                    {delivered ? `Livré le ${formatDate((order as any).updated_at || order.created_at)}` : order.status === 'refunded' ? 'Remboursée' : 'Annulée'}
                                  </span>
                                </span>
                              </button>
                              {canRebuy ? (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/listings/${order.listing_id}`)}
                                  className="h-10 shrink-0 rounded-xl border border-gray-200 px-3 text-sm font-semibold text-gray-900 hover:bg-gray-50"
                                >
                                  Racheter
                                </button>
                              ) : (
                                <span className="shrink-0 text-sm font-semibold tabular-nums text-gray-700">{formatPrice(order.total_amount)}</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
};

export default MesCommandesPage;