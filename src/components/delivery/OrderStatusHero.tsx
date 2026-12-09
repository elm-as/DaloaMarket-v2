import React from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  MessageCircle,
  Phone,
  Scale,
  Store,
  Truck,
  XCircle,
} from 'lucide-react';
import { cn, formatDate, formatPrice } from '../../lib/utils';
import type { Order } from '../../types/order';
import { getTimelineProgress, type UserRole } from './OrderStatusTimeline';
import { getClosedCopy } from './orderClosedCopy';
import { InlineSellerRating } from './InlineSellerRating';
import { supabase } from '../../lib/supabase';
import toast from 'react-hot-toast';

/** Article refusé ou non remis : le livreur le rapporte, le vendeur confirme l'avoir récupéré. */
function ReturnToSellerBox({ orderId, confirmedAt }: { orderId: string; confirmedAt?: string | null }) {
  const [done, setDone] = React.useState(Boolean(confirmedAt));
  const [busy, setBusy] = React.useState(false);
  if (done) {
    return (
      <p className="mt-3 flex items-center gap-2 rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-[13px] font-semibold text-emerald-700">
        <CheckCircle2 className="h-4 w-4" /> Article récupéré
      </p>
    );
  }
  return (
    <div className="mt-3 flex items-center gap-3 rounded-2xl bg-gray-50 px-3.5 py-2.5">
      <Truck className="h-4 w-4 shrink-0 text-gray-600" />
      <p className="flex-1 text-[13px] text-gray-700">Le livreur vous rapporte l’article. Vérifiez-le à son arrivée.</p>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const { data, error } = await (supabase as any).rpc('confirm_item_returned', { p_order_id: orderId });
          setBusy(false);
          if (error || !data?.success) {
            toast.error('Impossible d’enregistrer le retour. Réessayez.');
            return;
          }
          setDone(true);
        }}
        className="min-h-[44px] shrink-0 rounded-xl border border-gray-200 bg-white px-3 text-[13px] font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-50"
      >
        {busy ? '...' : 'Je l’ai récupéré'}
      </button>
    </div>
  );
}

interface OrderStatusHeroProps {
  order: Order;
  role: UserRole;
  userId?: string | null;
}

/**
 * DA claire : carte blanche, la couleur de la situation ne sert qu'à la
 * pastille d'icône et à la barre de progression. Orange = en cours,
 * vert = livrée, rouge = litige, bleu = litige réglé, gris = annulée.
 */
const TONES = {
  progress: { bubble: 'bg-[#FFF4E6] text-[#E65100]', bar: 'bg-[#FF9800]' },
  success: { bubble: 'bg-emerald-50 text-emerald-700', bar: 'bg-emerald-500' },
  dispute: { bubble: 'bg-red-50 text-red-600', bar: 'bg-red-500' },
  resolved: { bubble: 'bg-[#E5F0FF] text-[#0066CC]', bar: 'bg-[#0066CC]' },
  cancelled: { bubble: 'bg-gray-100 text-gray-500', bar: 'bg-gray-300' },
} as const;
type Tone = keyof typeof TONES;

const SUPPORT_WHATSAPP = 'https://wa.me/2250704163361';

/**
 * Encadré d'état en tête du suivi de commande : il change de couleur et de
 * contenu avec la commande — en cours, livrée, litige, litige réglé, annulée —
 * et répond à « où en est-on et que dois-je faire ».
 */
export const OrderStatusHero: React.FC<OrderStatusHeroProps> = ({ order, role, userId }) => {
  const navigate = useNavigate();
  const delivery = Array.isArray(order.delivery_assignment)
    ? order.delivery_assignment[0]
    : (order.delivery_assignment as any);
  const isPickup = order.delivery_mode === 'pickup' || order.delivery_mode === 'pickup_point';
  const isDelivered = order.status === 'delivered' || order.status === 'completed';
  const closed = getClosedCopy(order, userId);
  const returnAssignment = Array.isArray(order.delivery_assignment) ? order.delivery_assignment[0] : (order.delivery_assignment as any);

  /* ── Annulée / litige / litige réglé ── */
  if (closed) {
    const Icon = closed.kind === 'dispute' ? AlertTriangle : closed.kind === 'resolved' ? Scale : XCircle;
    return (
      <Shell>
        <div className="flex items-start gap-3.5">
          <IconBubble tone={closed.kind}>
            <Icon className="h-6 w-6" />
          </IconBubble>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-tight">{closed.title}</h2>
            <p className="mt-1 text-[13px] leading-snug text-gray-500">{closed.message}</p>
          </div>
        </div>
        <p className="mt-4 rounded-2xl bg-gray-50 px-3.5 py-2.5 text-[13px] font-semibold text-gray-700">
          {closed.money}
        </p>
        {userId === order.seller_id && returnAssignment?.return_to_seller && (
          <ReturnToSellerBox orderId={order.id} confirmedAt={returnAssignment.return_confirmed_at} />
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => navigate(closed.kind === 'cancelled' ? '/' : '/mes-commandes')}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#E65100] hover:underline"
          >
            {closed.kind === 'cancelled' ? (
              'Voir d’autres articles'
            ) : (
              <>
                <ArrowLeft className="h-3.5 w-3.5" /> Mes commandes
              </>
            )}
          </button>
          <a
            href={SUPPORT_WHATSAPP}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-[13px] font-semibold text-gray-900 hover:bg-gray-50"
          >
            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> {closed.contest ? 'Contester avec le support' : 'Aide WhatsApp'}
          </a>
        </div>
      </Shell>
    );
  }

  /* ── Livrée ── */
  if (isDelivered) {
    const when = delivery?.delivered_at || delivery?.buyer_confirmed_at;
    // Livraison validée par l'équipe à l'issue d'un litige.
    const settledByTeam = Boolean(delivery?.resolved_at);
    const title = settledByTeam
      ? 'Litige réglé · livraison validée'
      : role === 'seller'
        ? 'Vente conclue'
        : isPickup
          ? 'Article retiré'
          : role === 'delivery'
            ? 'Course terminée'
            : 'Commande livrée';
    return (
      <Shell>
        <div className="flex items-start gap-3.5">
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 16 }}
          >
            <IconBubble tone="success">
              <CheckCircle2 className="h-6 w-6" />
            </IconBubble>
          </motion.div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-tight">{title}</h2>
            <p className="mt-1 text-[13px] text-gray-500">
              {when ? `Le ${formatDate(when)}` : 'Remise confirmée'} · {formatPrice(order.total_amount)}
            </p>
          </div>
        </div>
        <ProgressBar done={1} total={1} tone="success" />
        {role === 'buyer' && userId && order.listing_id && (
          <div className="mt-4 border-t border-gray-100 pt-3.5 text-gray-900">
            <InlineSellerRating
              userId={userId}
              sellerId={order.seller_id}
              listingId={order.listing_id}
              isPickup={isPickup}
              driverId={isPickup ? null : delivery?.delivery_person_id ?? null}
            />
          </div>
        )}
      </Shell>
    );
  }

  /* ── En cours ── */
  const progress = getTimelineProgress(order, role);
  const Icon = isPickup ? Store : Truck;
  const driverPhone = order.delivery_person?.phone;
  const showCallDriver = role === 'buyer' && !isPickup && !!driverPhone && order.status === 'in_transit';
  const isCod = order.payment_method === 'cod';
  const onTheWay = ['picked_up', 'in_transit'].includes(delivery?.status ?? '') || order.status === 'in_transit';

  return (
    <Shell>
      <div className="flex items-start gap-3.5">
        <IconBubble tone="progress" className="relative">
          <span className="absolute inset-0 animate-ping rounded-2xl bg-[#FFE0B2]/60" />
          <Icon className="relative h-6 w-6" />
        </IconBubble>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-gray-500">
            Étape {Math.min(progress.done + 1, progress.total)} sur {progress.total}
          </p>
          <h2 className="text-lg font-bold leading-tight">{progress.label}</h2>
          <p className="mt-1 text-[13px] leading-snug text-gray-500">{progress.description}</p>
        </div>
      </div>
      <ProgressBar done={progress.done} total={progress.total} tone="progress" />
      {/* Paiement à la livraison : le montant exact reste visible jusqu'à la remise. */}
      {isCod && role === 'buyer' && (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] p-3.5">
          <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-[#E65100]" />
          <div>
            <p className="text-[12px] text-gray-500">À payer à la livraison</p>
            <p className="text-xl font-bold tabular-nums text-gray-900">{formatPrice(order.total_amount)}</p>
            <p className="text-[12px] text-gray-500">
              {onTheWay ? 'Préparez la somme en espèces, le livreur arrive.' : 'Vous payez en espèces quand vous recevez le colis.'}
            </p>
          </div>
        </div>
      )}
      {showCallDriver && (
        <a
          href={`tel:${driverPhone}`}
          className="mt-4 flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 text-[14px] font-semibold text-white hover:bg-emerald-800"
        >
          <Phone className="h-4 w-4" /> Appeler le livreur
        </a>
      )}
    </Shell>
  );
};

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <motion.section
    initial={{ opacity: 0, y: 6 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.2 }}
    className="rounded-3xl border border-gray-200 bg-white p-5 text-gray-900 shadow-sm"
    aria-live="polite"
  >
    {children}
  </motion.section>
);

const IconBubble: React.FC<{ tone: Tone; className?: string; children: React.ReactNode }> = ({ tone, className, children }) => (
  <div className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl', TONES[tone].bubble, className)}>
    {children}
  </div>
);

/** Barre en segments : une case par étape du parcours. */
const ProgressBar: React.FC<{ done: number; total: number; tone: Tone }> = ({ done, total, tone }) => (
  <div className="mt-4 flex gap-1" aria-hidden>
    {Array.from({ length: total }).map((_, i) => (
      <div key={i} className={cn('h-1.5 flex-1 rounded-full', i < done ? TONES[tone].bar : 'bg-gray-100')} />
    ))}
  </div>
);
