import { useIsDesktop } from '../hooks/useIsDesktop';
import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Package as PackageIcon, CheckCircle, Truck, MapPin,
  Phone, ShoppingBag, XCircle, User as UserIcon,
  AlertTriangle, Clock, MessageCircle, ChevronRight, ChevronDown, Eye, EyeOff, Store, Route, Sparkles
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fetchContactPhones } from '../lib/contacts';
import { useSupabase } from '../hooks/useSupabase';
import { usePageTitle } from '../hooks/usePageTitle';
import { formatPrice, formatDate, cn } from '../lib/utils';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { ErrorState } from '../components/ui/ErrorState';
import { DeliveryOtpInputSection } from '../components/delivery/DeliveryOtpInputSection';
import { OrderStatusTimeline } from '../components/delivery/OrderStatusTimeline';
import type { UserRole } from '../components/delivery/OrderStatusTimeline';
import { OrderTrackingHeader } from '../components/delivery/OrderTrackingHeader';
import { OrderStatusHero } from '../components/delivery/OrderStatusHero';
import { SellerSection } from '../components/delivery/SellerSection';
import { BuyerSection } from '../components/delivery/BuyerSection';
import { GiftOrderCard } from '../components/delivery/GiftOrderCard';
import { WebDeliveryRadarCard } from '../components/delivery/WebDeliveryRadarCard';
import { friendlyError } from '../lib/messages';
import type { Order } from '../types/order';

/* ─────────────── TYPES ─────────────── */

interface ListingSummary {
  title: string;
  photos: string[];
}

export function getStatusInfo(order: Order): { label: string; color: string; bgColor: string; borderColor: string } {
  const isPickup = order.delivery_mode === 'pickup' || order.delivery_mode === 'pickup_point';
  const isCod = order.payment_method === 'cod';
  const isCashAtShop = order.payment_method === 'cash_at_shop';
  const delivery = Array.isArray(order.delivery_assignment) 
    ? order.delivery_assignment[0] 
    : (order.delivery_assignment as any);

  if (order.status === 'cancelled') {
    return { label: 'Annulée', color: 'text-red-700', bgColor: 'bg-red-50', borderColor: 'border-red-200' };
  }
  if (order.status === 'disputed' || delivery?.status === 'disputed') {
    return { label: 'Litige en cours', color: 'text-red-700', bgColor: 'bg-red-50', borderColor: 'border-red-200' };
  }
  if (order.status === 'delivered' || order.status === 'completed') {
    return { 
      label: isPickup ? 'Retiré en boutique ✓' : 'Livré ✓', 
      color: 'text-emerald-700', 
      bgColor: 'bg-emerald-50', 
      borderColor: 'border-emerald-200' 
    };
  }
  if (order.status === 'in_transit') {
    return { label: 'En livraison', color: 'text-[var(--color-primary-700)]', bgColor: 'bg-orange-50', borderColor: 'border-orange-200' };
  }

  // Pending & Paid states
  if (isCashAtShop) {
    return { label: 'Réservation boutique', color: 'text-amber-700', bgColor: 'bg-amber-50', borderColor: 'border-amber-200' };
  }
  if (isPickup) {
    return { label: 'Prêt pour retrait', color: 'text-blue-700', bgColor: 'bg-blue-50', borderColor: 'border-blue-200' };
  }
  if (isCod) {
    if (delivery?.status === 'pending_seller_confirmation') {
      return { label: 'En attente confirmation vendeur', color: 'text-amber-700', bgColor: 'bg-amber-50', borderColor: 'border-amber-200' };
    }
    if (delivery?.status === 'awaiting_pickup') {
      return { label: 'En attente d\'un coursier', color: 'text-blue-700', bgColor: 'bg-blue-50', borderColor: 'border-blue-200' };
    }
    if (delivery?.status === 'accepted') {
      return { label: 'Coursier assigné', color: 'text-[#0066CC]', bgColor: 'bg-[#E5F0FF]', borderColor: 'border-blue-200' };
    }
    return { label: 'Paiement à la livraison', color: 'text-amber-700', bgColor: 'bg-amber-50', borderColor: 'border-amber-200' };
  }

  if (delivery?.status === 'pending_seller_confirmation') return { label: 'En attente du vendeur', color: 'text-amber-700', bgColor: 'bg-amber-50', borderColor: 'border-amber-200' };
  if (delivery?.status === 'awaiting_pickup') return { label: 'En attente d\'un livreur', color: 'text-blue-700', bgColor: 'bg-blue-50', borderColor: 'border-blue-200' };
  if (delivery?.status === 'accepted') return { label: 'Livreur en route', color: 'text-[#0066CC]', bgColor: 'bg-[#E5F0FF]', borderColor: 'border-blue-200' };
  return { label: 'Payée (Séquestre)', color: 'text-blue-700', bgColor: 'bg-blue-50', borderColor: 'border-blue-200' };
}

/* ─────────────── MAIN PAGE ─────────────── */

const OrderTrackingPage: React.FC = () => {
  const isDesktop = useIsDesktop();
  usePageTitle('Suivi de commande');
  const navigate = useNavigate();
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useSupabase();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Position du livreur reçue en direct par la carte « livreur en direct ».
  const [liveDriverPos, setLiveDriverPos] = useState<[number, number] | null>(null);

  const fetchOrder = useCallback(async () => {
    if (!orderId || !user) return;

    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('orders')
        .select('*, delivery_assignment:delivery_assignments(*)')
        .eq('id', orderId)
        .single();

      if (fetchError) throw fetchError;
      if (!data) throw new Error('Commande introuvable');

      const orderData = data as unknown as Order;

      if (orderData.listing_id) {
        const { data: listingData } = await supabase
          .from('listings')
          .select('title, photos')
          .eq('id', orderData.listing_id)
          .single();

        if (listingData) {
          const listing = listingData as ListingSummary;
          orderData.listing_title = listing.title;
          orderData.listing_photos = listing.photos;
        }
      }

      const dpId = Array.isArray(orderData.delivery_assignment) 
        ? orderData.delivery_assignment[0]?.delivery_person_id 
        : (orderData.delivery_assignment as any)?.delivery_person_id;

      if (dpId) {
        const { data: dpData } = await supabase
          .from('delivery_persons')
          .select('name, phone')
          .eq('id', dpId)
          .maybeSingle();

        if (dpData) {
          orderData.delivery_person = {
            name: dpData.name || 'Livreur',
            phone: dpData.phone || '',
          };
        }
      }

      if (orderData.buyer_id) {
        const { data: buyerData } = await supabase
          .from('users')
          .select('full_name')
          .eq('id', orderData.buyer_id)
          .single();

        if (buyerData) {
          orderData.buyer_name = buyerData.full_name || 'Acheteur';
        }
        // Téléphone de l'acheteur : réservé aux parties de la commande.
        const phones = await fetchContactPhones([orderData.buyer_id]);
        orderData.buyer_phone = phones.get(orderData.buyer_id) || '';
      }

      if (orderData.seller_id) {
        const { data: sellerData } = await supabase
          .from('users')
          // `public.users` n'a pas de colonnes `latitude`/`longitude` : les demander
          // faisait échouer toute la requête en 400 et le nom du vendeur restait vide.
          // Les coordonnées de la boutique sont dans `shop_latitude`/`shop_longitude`.
          .select('full_name, district, shop_latitude, shop_longitude')
          .eq('id', orderData.seller_id)
          .single();

        if (sellerData) {
          orderData.seller_name = sellerData.full_name || 'Vendeur';
          if (sellerData.shop_latitude && sellerData.shop_longitude) {
            orderData.seller_lat = sellerData.shop_latitude;
            orderData.seller_lng = sellerData.shop_longitude;
          }
        }
      }

      setOrder(orderData);
    } catch (err: unknown) {
      setError(friendlyError(err, 'Impossible de charger la commande'));
    } finally {
      setLoading(false);
    }
  }, [orderId, user]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <ErrorState
          message={error || 'Commande introuvable'}
          onRetry={fetchOrder}
        />
      </div>
    );
  }

  const isBuyer = user?.id === order.buyer_id;
  const isSeller = user?.id === order.seller_id;
  const deliveryAssignment = Array.isArray(order.delivery_assignment) 
    ? order.delivery_assignment[0] 
    : (order.delivery_assignment as any);
  const isDeliveryPerson = user?.id === deliveryAssignment?.delivery_person_id;
  const isPickup = order.delivery_mode === 'pickup' || order.delivery_mode === 'pickup_point';
  const isCashAtShop = order.payment_method === 'cash_at_shop';

  const userRole: UserRole = isSeller ? 'seller' : isBuyer ? 'buyer' : isDeliveryPerson ? 'delivery' : 'other';
  const isCancelledOrDisputed = order.status === 'cancelled' || deliveryAssignment?.status === 'disputed';
  const isDone = order.status === 'delivered' || order.status === 'completed';
  const deliveredAt = deliveryAssignment?.delivered_at || deliveryAssignment?.buyer_confirmed_at;
  const journeySummary = `${isPickup ? 4 : 5} étapes${deliveredAt ? ` · terminé le ${formatDate(deliveredAt)}` : ''}`;
  const hasMap = order.seller_lat != null && order.seller_lng != null;
  // Même règle que la carte d'en-tête : seulement pour une commande en cours.
  const desktopMap = isDesktop && hasMap && !isCancelledOrDisputed && !isDone;
  const productPhoto = order.listing_photos?.[0];

  return (
    <div
      className={cn(
        'w-full max-w-2xl lg:max-w-none mx-auto pb-12 lg:px-6',
        // Maquette WebSuivi : sur ordinateur, la carte occupe la gauche et tout le reste tient à droite.
        desktopMap && 'lg:mx-auto lg:grid lg:max-w-[1440px] lg:grid-cols-[minmax(0,1fr)_460px] lg:items-start lg:gap-6 lg:pt-6'
      )}
    >
      <div className={cn(desktopMap && 'lg:sticky lg:top-[96px]')}>
        <OrderTrackingHeader
          order={order}
          liveDriverPosition={liveDriverPos}
          mapHeight={desktopMap ? 'calc(100vh - 140px)' : '200px'}
        />
      </div>

      <div
        className={cn(
          'px-4 lg:px-0 space-y-3.5 pt-3.5 max-w-2xl mx-auto',
          desktopMap
            ? 'lg:max-w-none lg:pt-0 lg:space-y-4'
            : 'lg:grid lg:grid-cols-[1fr_380px] lg:gap-6 lg:space-y-0 lg:items-start lg:max-w-5xl'
        )}
      >
        <div className="space-y-3.5">
          <OrderStatusHero order={order} role={userRole} userId={user?.id} />

          {!isCancelledOrDisputed && !isDone && !isPickup && deliveryAssignment?.id && deliveryAssignment?.delivery_person_id && (
            <WebDeliveryRadarCard
              assignmentId={deliveryAssignment.id}
              driverName={order.delivery_person?.name || 'Coursier DaloaDelivery'}
              driverPhone={order.delivery_person?.phone || null}
              deliveryAddress={order.delivery_address}
              destLat={(order as any).delivery_lat ?? null}
              destLng={(order as any).delivery_lng ?? null}
              onDriverLocation={setLiveDriverPos}
            />
          )}

          {!isCancelledOrDisputed && (isBuyer || isSeller || isDeliveryPerson) && (
            <GiftOrderCard order={order as any} role={isBuyer ? 'buyer' : isSeller ? 'seller' : 'driver'} />
          )}

          {!isCancelledOrDisputed && (
            <>
              {isSeller && <SellerSection order={order} onChanged={fetchOrder} />}
              {isBuyer && <BuyerSection order={order} onChanged={fetchOrder} />}
              {isDeliveryPerson && !isPickup && order.delivery_assignment?.[0] && (
                <DeliveryOtpInputSection order={order} onSuccess={fetchOrder} />
              )}
            </>
          )}

          {!isCancelledOrDisputed && !isDone && (
            <OrderStatusTimeline order={order} role={userRole} />
          )}
          {/* Une fois livrée, la frise n'est plus l'information principale : repliée. */}
          {!isCancelledOrDisputed && isDone && (
            <details className="group space-y-3.5">
              <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl border border-gray-100 bg-white px-4 py-3.5 transition-colors hover:bg-gray-50 [&::-webkit-details-marker]:hidden">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[var(--color-primary)]">
                  <Route className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900">Parcours de la commande</span>
                  <span className="block text-xs text-gray-500">
                    {journeySummary}
                  </span>
                </span>
                <ChevronDown className="h-5 w-5 shrink-0 text-gray-400 transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <OrderStatusTimeline order={order} role={userRole} />
            </details>
          )}
        </div>

        <div className={cn('space-y-4', !desktopMap && 'lg:sticky lg:top-20')}>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className={cn(
              'bg-white rounded-2xl p-4 shadow-sm border border-gray-100',
              isCancelledOrDisputed && 'opacity-60',
            )}>
              <div className="flex items-start gap-3.5">
                {productPhoto ? (
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-gray-100 flex-shrink-0 border border-gray-100">
                    <img
                      src={productPhoto}
                      alt={order.listing_title || 'Produit'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center flex-shrink-0">
                    <PackageIcon className="w-7 h-7 text-gray-300" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <h2 className="text-[16px] font-bold text-gray-900 leading-snug truncate">
                    {order.listing_title || 'Commande'}
                  </h2>
                  <p className="text-[12px] text-gray-400 mt-0.5 font-medium">
                    N° {order.id.slice(0, 8).toUpperCase()} · {formatDate(order.created_at)}
                  </p>
                  {order.variant_label && (
                    <p className="text-[12px] font-extrabold text-orange-600 mt-1">
                      Taille : {order.variant_label}{order.quantity && order.quantity > 1 ? ` · Quantité : ${order.quantity}` : ''}
                    </p>
                  )}
                  {(order as any).grouped_run_id && (
                    <div className="mt-2 flex items-center gap-1.5 p-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 font-bold">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>Livraison Groupée Multi-Marchands</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3.5 border-t border-gray-100 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-gray-500">Produit</span>
                  <span className="text-[13px] font-medium text-gray-700">
                    {order.quantity && order.unit_price ? `${order.quantity} × ${formatPrice(order.unit_price)}` : formatPrice(order.product_amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-gray-500">
                    {isPickup ? 'Retrait boutique' : 'Livraison'}
                  </span>
                  <span className="text-[13px] font-medium text-gray-700">
                    {isPickup ? 'Gratuit (0 FCFA)' : formatPrice(order.delivery_fee)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-dashed border-gray-200">
                  <span className="text-[14px] font-bold text-gray-900">Total</span>
                  <span className="text-[18px] font-black text-gray-900">{formatPrice(order.total_amount)}</span>
                </div>
              </div>
            </div>
          </motion.div>

          {isPickup && !isCancelledOrDisputed && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.2 }}
            >
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
                <h3 className="text-[15px] font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <Store className="w-4 h-4 text-amber-500" />
                  Informations de retrait
                </h3>
                <div className="space-y-3">
                  {order.seller_name && (
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                      <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center flex-shrink-0 text-amber-600">
                        <Store className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] uppercase font-bold text-gray-400 tracking-wider">Boutique</p>
                        <p className="text-[14px] font-semibold text-gray-900 truncate">{order.seller_name}</p>
                      </div>
                    </div>
                  )}
                  <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-100 text-[12px] text-amber-800 leading-snug">
                    <p className="font-semibold mb-0.5">Mode : Retrait sur place</p>
                    <p>
                      {isCashAtShop
                        ? `Présentez votre numéro de commande #${order.id.slice(0, 8).toUpperCase()} et réglez ${formatPrice(order.total_amount)} au vendeur.`
                        : `Présentez votre numéro de commande #${order.id.slice(0, 8).toUpperCase()} pour retirer l'article déjà réglé.`}
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {!isPickup && !isCancelledOrDisputed && (order.delivery_person?.name || order.delivery_person?.phone || (order.delivery_address && (isBuyer || isDeliveryPerson))) && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.2 }}
            >
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
                <h3 className="text-[15px] font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[var(--color-primary)]" />
                  Infos de livraison
                </h3>
                <div className="space-y-3">
                  {order.delivery_person?.name && (
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                      <div className="w-10 h-10 rounded-full bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0">
                        <Truck className="w-5 h-5 text-[var(--color-primary)]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] uppercase font-bold text-gray-400 tracking-wider">Livreur</p>
                        <p className="text-[14px] font-semibold text-gray-900">{order.delivery_person.name}</p>
                      </div>
                      {order.delivery_person.phone && (
                        <a
                          href={`tel:${order.delivery_person.phone}`}
                          className="w-10 h-10 rounded-full bg-[var(--color-primary)] flex items-center justify-center flex-shrink-0 active:scale-90 transition-transform shadow-md shadow-[var(--color-primary)]/25"
                        >
                          <Phone className="w-4 h-4 text-white" />
                        </a>
                      )}
                    </div>
                  )}
                  {(isBuyer || isDeliveryPerson) && order.delivery_address && (
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                      <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center flex-shrink-0">
                        <MapPin className="w-5 h-5 text-blue-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] uppercase font-bold text-gray-400 tracking-wider">Adresse de livraison</p>
                        <p className="text-[14px] font-medium text-gray-900">{order.delivery_address}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" />
                    </div>
                  )}
                  {isSeller && (
                    <p className="text-[11px] text-gray-400 italic px-1">
                      L'adresse de livraison n'est visible que par le livreur et l'acheteur.
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OrderTrackingPage;
