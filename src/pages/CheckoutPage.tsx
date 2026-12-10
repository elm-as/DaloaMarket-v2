import React from 'react';
import { useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Gift, MapPin, Store, Truck } from 'lucide-react';
import { useCart } from '../contexts/CartContext';
import { useSupabase } from '../hooks/useSupabase';
import { useSystemSettings } from '../hooks/useSystemSettings';
import { usePageTitle } from '../hooks/usePageTitle';
import { Card } from '../components/ui/Card';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { EmptyState } from '../components/ui/EmptyState';
import { useCheckoutData } from '../components/checkout/useCheckoutData';
import { useCheckoutSubmit } from '../components/checkout/useCheckoutSubmit';
import { CheckoutStepHeader } from '../components/checkout/CheckoutStepHeader';
import { CheckoutStepMode } from '../components/checkout/CheckoutStepMode';
import { CheckoutStepAddress } from '../components/checkout/CheckoutStepAddress';
import { CheckoutStepPayment } from '../components/checkout/CheckoutStepPayment';
import { GiftRecipientCard } from '../components/checkout/GiftRecipientCard';
import { formatCiPhone, giftRecipientError, type GiftRecipient } from '../lib/gifts';

const DoneRow: React.FC<{ icon: React.ReactNode; label: string; value: string; sub?: string; onEdit: () => void }> = ({
  icon,
  label,
  value,
  sub,
  onEdit,
}) => (
  <div className="flex items-center gap-3 rounded-[18px] border border-gray-200 bg-white p-4">
    {icon}
    <div className="min-w-0 flex-1">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="truncate text-[15px] font-bold text-gray-900">{value}</p>
      {sub && <p className="text-[13px] text-gray-600">{sub}</p>}
    </div>
    <button type="button" onClick={onEdit} className="min-h-[44px] px-2 text-sm font-semibold text-[#E65100]">
      Modifier
    </button>
  </div>
);

const CheckoutPage: React.FC = () => {
  const { listingId } = useParams<{ listingId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user, userProfile } = useSupabase();
  const { phaseConfig, paymentConfig } = useSystemSettings();
  const { items: cartItems, clearCart, removeFromCart, updateQuantity } = useCart();
  const isCartMode = !listingId || listingId === 'cart';
  // « Offrir » (?cadeau=1) : un seul article, livré à quelqu'un d'autre, payé par Mobile Money.
  const giftRequested = !isCartMode && searchParams.get('cadeau') === '1';
  const [gift, setGift] = React.useState<GiftRecipient>({ recipient_name: '', recipient_phone: '', message: '' });
  const [giftError, setGiftError] = React.useState<string | null>(null);
  usePageTitle(giftRequested ? 'Offrir' : 'Commander');

  const stateVariantId =
    !isCartMode && location.state && typeof location.state === 'object'
      ? (location.state as { variantId?: string }).variantId
      : undefined;
  const requestedVariantId = !isCartMode
    ? stateVariantId || searchParams.get('variant') || undefined
    : undefined;

  const data = useCheckoutData({
    listingId,
    requestedVariantId,
    userId: user?.id,
    userProfile: userProfile as Record<string, any> | null,
    phaseConfig: phaseConfig as Record<string, any>,
    paymentConfig: paymentConfig as Record<string, any> | null,
    cart: { items: cartItems, removeFromCart, updateQuantity },
  });

  const isGift = giftRequested && !data.isDigital;
  const giftBlocked: string | null = !isGift
    ? null
    : data.onlineDisabled
      ? 'Le paiement Mobile Money est suspendu pour le moment. Un cadeau se paie toujours en ligne : réessayez un peu plus tard.'
      : !data.loading && data.deliveryMode === 'pickup'
        ? 'Cette boutique ne livre pas à domicile. Vous ne pouvez pas faire livrer ce cadeau.'
        : null;

  // Le mode cadeau commence à « Livrer à » et ne propose que Mobile Money.
  React.useEffect(() => {
    if (!isGift || data.loading || giftBlocked) return;
    if (data.step === 1) data.setStep(2);
    if (data.paymentMethod !== 'online') data.setPaymentMethod('online');
  }, [isGift, data.loading, giftBlocked, data.step, data.paymentMethod]); // eslint-disable-line react-hooks/exhaustive-deps

  const { paying, handlePay } = useCheckoutSubmit({
    user: user as any,
    paymentConfig: paymentConfig as Record<string, any> | null,
    onlineDisabled: data.onlineDisabled,
    isCartMode: data.isCartMode,
    isDigital: data.isDigital,
    cartItems,
    clearCart,
    listing: data.listing,
    directSelectedVariant: data.directSelectedVariant,
    requestedVariantId,
    deliveryMode: data.deliveryMode,
    paymentMethod: data.paymentMethod,
    deliveryAddress: data.deliveryAddress,
    deliveryLatitude: data.deliveryLatitude,
    deliveryLongitude: data.deliveryLongitude,
    distanceKm: data.distanceKm,
    deliveryFeesBySeller: data.deliveryFeesBySeller,
    isOutOfZone: data.isOutOfZone,
    isPickupAllowed: data.isPickupAllowed,
    isCodAllowed: data.isCodAllowed,
    isCodBlocked: data.isCodBlocked,
    codBlockedFormattedDate: data.codBlockedFormattedDate,
    quoteStatus: data.quoteStatus,
    quoteId: data.totals.quoteReady ? data.serverQuote?.id : undefined,
    totals: data.totals,
    setStep: data.setStep,
    setAddressError: data.setAddressError,
    bumpQuoteNonce: data.bumpQuoteNonce,
    gift: isGift ? gift : null,
  });

  if (data.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (data.isCartMode && cartItems.length === 0) {
    return (
      <div className="min-h-screen bg-stone-50">
        <div className="mx-4 max-w-lg pt-10 md:mx-auto">
          <Card className="rounded-xl border border-stone-200 p-6">
            <EmptyState
              title="Votre panier est vide"
              description="Ajoutez des articles à votre panier avant de finaliser votre commande."
              action={{ label: 'Voir les annonces', onClick: () => navigate('/') }}
            />
          </Card>
        </div>
      </div>
    );
  }

  if (!data.isCartMode && (data.notFound || !data.listing)) {
    return (
      <div className="min-h-screen bg-stone-50">
        <div className="mx-4 max-w-lg pt-10 md:mx-auto">
          <Card className="rounded-xl border border-stone-200 p-6">
            <EmptyState
              title="Article indisponible"
              description="Cette annonce n'existe pas ou a été retirée de la vente."
              action={{ label: 'Retour aux annonces', onClick: () => navigate('/') }}
            />
          </Card>
        </div>
      </div>
    );
  }

  if (giftBlocked) {
    return (
      <div className="min-h-screen bg-stone-50">
        <div className="mx-4 max-w-lg pt-10 md:mx-auto">
          <Card className="rounded-xl border border-stone-200 p-6">
            <EmptyState
              title="Impossible d'offrir pour l'instant"
              description={giftBlocked}
              action={{ label: "Retour à l'article", onClick: () => navigate(`/listings/${listingId}`) }}
            />
          </Card>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className="min-h-screen bg-[#F8F9FA] pb-28 pb-safe"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
    >
      <CheckoutStepHeader
        title={isGift ? 'Offrir' : 'Commander'}
        step={data.step}
        deliveryMode={data.deliveryMode}
        onBack={isGift && data.step === 2 ? () => navigate(-1) : data.handleHeaderBack}
        onSelectStep={data.handleSelectStep}
      />

      <div className="mx-auto max-w-3xl space-y-4 px-4 py-5">
        {/* Une seule page (maquette Commander) : les choix déjà faits restent visibles, avec « Modifier ». */}
        {isGift && (
          <div className="flex items-center gap-3 rounded-[18px] border border-[#FFE0B2] bg-[#FFF4E6] p-4">
            <Gift className="h-5 w-5 shrink-0 text-[#E65100]" />
            <p className="text-[14px] text-gray-800">
              Vous payez maintenant. Le livreur remet le cadeau à la personne, sans parler du prix.
            </p>
          </div>
        )}

        {data.step > 1 && !data.isDigital && !isGift && (
          <DoneRow
            icon={data.deliveryMode === 'pickup' ? <Store className="h-5 w-5 text-[#E65100]" /> : <Truck className="h-5 w-5 text-[#E65100]" />}
            label="Mode"
            value={data.deliveryMode === 'pickup' ? 'Retrait en boutique' : 'Livraison chez vous'}
            onEdit={() => data.setStep(1)}
          />
        )}
        {data.step === 3 && data.deliveryMode !== 'pickup' && !data.isDigital && (
          <DoneRow
            icon={<MapPin className="h-5 w-5 text-[#E65100]" />}
            label={isGift ? `Cadeau pour ${gift.recipient_name.trim()}` : 'Livrer à'}
            value={[data.deliveryDistrict, data.deliveryAddress].filter(Boolean).join(', ') || 'Adresse à préciser'}
            sub={isGift ? formatCiPhone(gift.recipient_phone) : (userProfile as { phone?: string } | null)?.phone || undefined}
            onEdit={() => data.setStep(2)}
          />
        )}

        {data.step === 1 && (
          <CheckoutStepMode
            context={{
              isCartMode: data.isCartMode,
              isDigital: data.isDigital,
              isPickupAllowed: data.isPickupAllowed,
              deliveryMode: data.deliveryMode,
              sellerSettings: data.sellerSettings,
            }}
            items={{
              cartItems,
              listing: data.listing,
              directSelectedVariant: data.directSelectedVariant,
            }}
            actions={{
              onSelectMode: (mode) => {
                data.setDeliveryMode(mode);
                if (mode === 'delivery' && data.paymentMethod === 'cash_at_shop') {
                  data.setPaymentMethod('online');
                }
                if (mode === 'pickup' && data.paymentMethod === 'cod') {
                  data.setPaymentMethod('cash_at_shop');
                }
              },
              onContinue: () => data.setStep(data.deliveryMode === 'pickup' ? 3 : 2),
            }}
          />
        )}

        {data.step === 2 && isGift && (
          <GiftRecipientCard
            value={gift}
            onChange={(next) => {
              setGift(next);
              if (giftError) setGiftError(null);
            }}
            error={giftError}
          />
        )}

        {data.step === 2 && (
          <CheckoutStepAddress
            addressState={{
              deliveryAddress: data.deliveryAddress,
              deliveryDistrict: data.deliveryDistrict,
              addressError: data.addressError,
              deliveryLatitude: data.deliveryLatitude,
              deliveryLongitude: data.deliveryLongitude,
            }}
            routeState={{
              isPickup: data.totals.isPickup,
              isOutOfZone: data.isOutOfZone,
              isCartMode: data.isCartMode,
              sellerCoords: data.sellerCoords,
              distanceKm: data.distanceKm,
              routing: data.routing,
              deliveryFee: data.totals.deliveryFee,
              sellerFeeCount: data.deliveryFeesBySeller.size,
            }}
            actions={{
              onLocationChange: (lat, lng) => {
                data.setDeliveryLatitude(lat);
                data.setDeliveryLongitude(lng);
              },
              onDistrictChange: (district, coords) => {
                data.setDeliveryDistrict(district);
                if (coords) {
                  data.setDeliveryLatitude(coords.latitude);
                  data.setDeliveryLongitude(coords.longitude);
                }
              },
              onAddressChange: (address) => {
                data.setDeliveryAddress(address);
                if (data.addressError) data.setAddressError(false);
              },
              onBack: () => (isGift ? navigate(-1) : data.setStep(1)),
              onNext: () => {
                if (isGift) {
                  const err = giftRecipientError(gift);
                  if (err) {
                    setGiftError(err);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                  }
                }
                data.handleStep2Next();
              },
            }}
          />
        )}

        {data.step === 3 && (
          <CheckoutStepPayment
            summary={{
              isCartMode: data.isCartMode,
              itemCount: cartItems.length,
              distanceKm: data.distanceKm,
              totals: data.totals,
            }}
            paymentState={{
              paymentMethod: data.paymentMethod,
              onlineDisabled: data.onlineDisabled,
              paymentNotice: (paymentConfig as { notice?: string } | null)?.notice,
              // Cadeau : Mobile Money seulement, le destinataire ne paie jamais.
              isPickupAllowed: isGift ? false : data.isPickupAllowed,
              isCodAllowed: isGift ? false : data.isCodAllowed,
              isCodBlocked: isGift ? false : data.isCodBlocked,
              codBlockedFormattedDate: data.codBlockedFormattedDate,
              isSelfCheckout: data.isSelfCheckout,
              quoteStatus: data.quoteStatus,
              paying,
              appliedPromo: data.appliedPromo,
            }}
            actions={{
              onSelectPaymentMethod: data.setPaymentMethod,
              onApplyPromo: data.setAppliedPromo,
              onBack: () => data.setStep(data.deliveryMode === 'pickup' ? 1 : 2),
              onPay: handlePay,
            }}
          />
        )}
      </div>
    </motion.div>
  );
};

export default CheckoutPage;
