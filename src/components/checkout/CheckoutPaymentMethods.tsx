import React from 'react';
import { Truck, CreditCard, Banknote, ShieldCheck, Store } from 'lucide-react';
import { cn, formatPrice } from '../../lib/utils';
import { BUYER_FEE_RATE } from '../../lib/pricing';
import { supportWhatsAppUrl } from '../../lib/support';
import type { CheckoutPaymentMethod } from './checkout.types';

interface CheckoutPaymentMethodsProps {
  config: {
    paymentMethod: CheckoutPaymentMethod;
    onlineDisabled: boolean;
    paymentNotice?: string | null;
    isPickup: boolean;
    isPickupAllowed: boolean;
    isCodAllowed: boolean;
    isCodBlocked: boolean;
    codBlockedFormattedDate: string;
    estimatedOnlineFee?: number;
  };
  onSelect: (method: CheckoutPaymentMethod) => void;
}

/**
 * Sélecteur de mode de règlement au checkout Web.
 * Annonce les frais éventuels directement sur chaque carte afin d'éviter toute hausse surprise.
 */
export const CheckoutPaymentMethods: React.FC<CheckoutPaymentMethodsProps> = ({
  config,
  onSelect,
}) => {
  const {
    paymentMethod,
    onlineDisabled,
    paymentNotice,
    isPickup,
    isPickupAllowed,
    isCodAllowed,
    isCodBlocked,
    codBlockedFormattedDate,
    estimatedOnlineFee = 0,
  } = config;

  const isDeliveryMode = !isPickup;
  const hasMultipleChoices = isPickupAllowed || isCodAllowed || isCodBlocked;
  const feePercentLabel = `${Math.round(BUYER_FEE_RATE * 100)} %`;
  const onlineFeeHint =
    estimatedOnlineFee > 0
      ? `Frais de service en ligne : +${formatPrice(estimatedOnlineFee)} (${feePercentLabel})`
      : `Frais de service en ligne : ${feePercentLabel}`;

  return (
    <div className="space-y-3.5 rounded-xl border border-stone-200 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 text-sm font-bold text-stone-900">
        <div className="flex items-center gap-2">
          <CreditCard size={16} className="text-[var(--color-primary)]" />
          <span>Mode de paiement</span>
        </div>
      </div>

      <div className={cn('grid gap-3', hasMultipleChoices ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1')}>
        {isDeliveryMode && isCodBlocked && (
          // Maquette « Commandes en espèces en pause » : on explique et on montre ce qui reste possible.
          <div className="rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] p-4 text-left sm:col-span-2">
            <p className="flex items-center gap-2 text-[15px] font-bold text-gray-900">
              <Banknote className="h-4 w-4 shrink-0 text-[#E65100]" />
              Commandes en espèces en pause
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-gray-700">
              Plusieurs colis ont été refusés à la porte. Pour protéger les vendeurs et les livreurs, le paiement à la livraison
              est en pause sur votre compte{codBlockedFormattedDate ? ` jusqu’au ${codBlockedFormattedDate}` : ''}.
              Vous pouvez payer par Mobile Money ou retirer en boutique. Votre fiabilité remonte à chaque commande réussie.
            </p>
            <a
              href={supportWhatsAppUrl('Bonjour, je conteste la pause du paiement à la livraison sur mon compte.')}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-[13px] font-semibold text-[#E65100]"
            >
              Ce n’est pas juste ? Contester
            </a>
          </div>
        )}

        <button
          type="button"
          disabled={onlineDisabled}
          onClick={() => !onlineDisabled && onSelect('online')}
          className={cn(
            'flex min-h-[88px] flex-col justify-between rounded-[14px] border-2 p-4 text-left transition-colors',
            onlineDisabled
              ? 'cursor-not-allowed border-stone-200 bg-stone-50 text-stone-400 opacity-60'
              : paymentMethod === 'online'
                ? 'border-[var(--color-primary)] bg-[#FFF4E6] text-stone-900'
                : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-bold">
              <CreditCard
                className={cn(
                  'h-4 w-4 shrink-0',
                  onlineDisabled ? 'text-stone-400' : 'text-[var(--color-primary)]'
                )}
              />
              <span>Mobile Money</span>
              {onlineDisabled && (
                <span className="ml-1 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-stone-700">
                  Indisponible
                </span>
              )}
              {!onlineDisabled && (
                <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                  Recommandé
                </span>
              )}
            </span>
            <div
              className={cn(
                'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                paymentMethod === 'online' && !onlineDisabled
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]'
                  : 'border-stone-300'
              )}
            >
              {paymentMethod === 'online' && !onlineDisabled && (
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
              )}
            </div>
          </div>
          <span className="mt-1 text-[13px] text-stone-600">
            {onlineDisabled && paymentNotice
              ? paymentNotice
              : 'Wave, Orange, MTN, Moov'}
          </span>
          {!onlineDisabled && (
            <span className="text-[13px] font-semibold text-emerald-700">
              {isPickup ? 'Argent gardé jusqu’au retrait' : 'Argent gardé jusqu’à la livraison'}
            </span>
          )}
          {!onlineDisabled && (
            <span className="text-[13px] tabular-nums text-stone-600">
              {onlineFeeHint}
            </span>
          )}
        </button>

        {isDeliveryMode && !isCodBlocked && isCodAllowed && (
          <button
            type="button"
            onClick={() => onSelect('cod')}
            className={cn(
              'flex min-h-[88px] flex-col justify-between rounded-[14px] border-2 p-4 text-left transition-colors',
              paymentMethod === 'cod'
                ? 'border-[var(--color-primary)] bg-[#FFF4E6] text-stone-900'
                : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-bold">
                <Banknote className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Paiement à la livraison</span>
              </span>
              <div
                className={cn(
                  'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                  paymentMethod === 'cod'
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]'
                    : 'border-stone-300'
                )}
              >
                {paymentMethod === 'cod' && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
              </div>
            </div>
            <span className="mt-1 text-[13px] text-stone-600">Espèces au livreur, montant exact à prévoir</span>
            <span className="text-[13px] text-stone-600">Aucun frais en plus</span>
          </button>
        )}

        {isPickupAllowed && isPickup && (
          <button
            type="button"
            onClick={() => onSelect('cash_at_shop')}
            className={cn(
              'flex min-h-[88px] flex-col justify-between rounded-[14px] border-2 p-4 text-left transition-colors',
              paymentMethod === 'cash_at_shop'
                ? 'border-[var(--color-primary)] bg-[#FFF4E6] text-stone-900'
                : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-bold">
                <Store className="h-4 w-4 shrink-0 text-amber-600" />
                <span>Espèces au magasin</span>
              </span>
              <div
                className={cn(
                  'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                  paymentMethod === 'cash_at_shop'
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]'
                    : 'border-stone-300'
                )}
              >
                {paymentMethod === 'cash_at_shop' && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
              </div>
            </div>
            <span className="mt-1 text-[13px] text-stone-600">Vous payez le vendeur sur place</span>
            <span className="text-[13px] text-stone-600">Aucun frais en plus</span>
          </button>
        )}
      </div>

      {paymentMethod === 'online' && !onlineDisabled && (
        <div className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-stone-700">
          <p className="flex items-start gap-1.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              Le vendeur n’est payé qu’après {isPickup ? 'le retrait' : 'la livraison'}. En cas de problème, vous pouvez ouvrir un litige.
            </span>
          </p>
        </div>
      )}

      {paymentMethod === 'cod' && (
        <div className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-stone-700">
          <p className="flex items-start gap-1.5">
            <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]" />
            <span>Vous payez le livreur après avoir vérifié le colis.</span>
          </p>
        </div>
      )}

      {paymentMethod === 'cash_at_shop' && (
        <div className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-stone-700">
          <p className="flex items-start gap-1.5">
            <Store className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>Vérifiez l&apos;article en boutique à Daloa et réglez sur place.</span>
          </p>
        </div>
      )}
    </div>
  );
};
