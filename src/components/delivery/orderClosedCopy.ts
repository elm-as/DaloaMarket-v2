import { formatPrice } from '../../lib/utils';
import type { Order } from '../../types/order';

export interface ClosedCopy {
  kind: 'dispute' | 'resolved' | 'cancelled';
  title: string;
  message: string;
  /** Où en est l'argent : la question que tout le monde se pose après une annulation. */
  money: string;
  /** Le vendeur peut contester : le bouton support dit « Contester avec le support ». */
  contest?: boolean;
}

/**
  * Texte d'une commande annulée ou en litige, selon le mode de paiement et
  * selon que l'on regarde en acheteur ou en vendeur. Renvoie null si la
  * commande suit son cours.
  */
export function getClosedCopy(order: Order, userId?: string | null): ClosedCopy | null {
  const delivery = Array.isArray(order.delivery_assignment)
    ? order.delivery_assignment[0]
    : (order.delivery_assignment as any);

  const isDisputed = delivery?.status === 'disputed' || order.status === 'disputed';
  const isCancelled = order.status === 'cancelled';
  if (!isCancelled && !isDisputed) return null;

  const isSeller = userId === order.seller_id;
  const isPickup = order.delivery_mode === 'pickup' || order.delivery_mode === 'pickup_point';
  const isCashAtShop = order.payment_method === 'cash_at_shop';
  const isCod = order.payment_method === 'cod';
  const cancelReasonRaw = (order as any).cancel_reason as string | undefined;
  const isSellerUnavailable = cancelReasonRaw === 'unavailable' || cancelReasonRaw === 'seller_unavailable';
  const isCodRefusal = cancelReasonRaw?.startsWith('cod_refused_') || cancelReasonRaw?.startsWith('cod_refusal:');
  const reason = String(cancelReasonRaw || '');
  const disputeReason = String(delivery?.dispute_reason || '');
  const isOnline = !isCod && !isCashAtShop;
  const rest = (order as any).delivery_group_id ? ' Le reste de votre commande suit son cours.' : '';

  // Tournée multi-boutiques : une boutique n'a pas pu être collectée.
  if (isCancelled && reason.startsWith('pickup_failed:')) {
    const why: Record<string, string> = {
      shop_closed: 'Le livreur a trouvé la boutique fermée.',
      item_missing: 'L’article n’était pas prêt au passage du livreur.',
      seller_unreachable: 'Le livreur n’a pas pu joindre le vendeur.',
      item_damaged: 'L’article était abîmé au moment de la collecte.',
    };
    const text = why[reason.slice('pickup_failed:'.length)] || 'Le livreur n’a pas pu récupérer l’article.';
    return isSeller
      ? { kind: 'cancelled', title: 'Collecte manquée', message: `${text} La commande est annulée.`, money: 'Aucun versement pour cette commande' }
      : {
          kind: 'cancelled',
          title: 'Cette boutique n’a pas pu livrer',
          message: text + rest,
          money: isOnline ? `Remboursement de ${formatPrice(order.total_amount)} en cours vers votre Mobile Money` : 'Vous ne payez pas cet article',
        };
  }

  // Article refusé à la porte, une partie de la commande seulement.
  if (reason.startsWith('refused_at_door:') || disputeReason.startsWith('refused_at_door')) {
    const motive = (reason.split(':')[1] || disputeReason.split(': ')[1] || '').trim();
    const why = motive ? `Motif : ${motive}.` : '';
    if (isSeller) {
      return {
        kind: isDisputed ? 'dispute' : 'cancelled',
        title: 'Article refusé par le client',
        message: `${why} Le livreur vous le rapporte.`.trim(),
        money: isDisputed ? 'Paiement bloqué le temps que l’équipe vérifie' : 'Aucun paiement',
      };
    }
    return {
      kind: isDisputed ? 'dispute' : 'cancelled',
      title: 'Article refusé à la livraison',
      message: `${why}${rest}`.trim() || 'Le livreur le rapporte à la boutique.',
      money: isDisputed ? 'Votre argent reste bloqué chez DaloaMarket le temps de vérifier' : 'Vous ne payez pas cet article',
    };
  }

  if (isCancelled && cancelReasonRaw?.startsWith('admin_refund')) {
    const partial = cancelReasonRaw === 'admin_refund_partial';
    if (isSeller) {
      return {
        kind: 'resolved',
        title: 'Litige réglé',
        message: partial
          ? 'L’acheteur était absent : le livreur a été dédommagé et le colis vous est rapporté.'
          : 'L’équipe DaloaMarket a tranché en faveur de l’acheteur.',
        money: 'Aucun versement pour cette commande',
      };
    }
    return {
      kind: 'resolved',
      title: 'Litige réglé',
      message: partial
        ? 'L’article vous est remboursé ; la course du livreur reste due.'
        : 'L’équipe DaloaMarket a tranché en votre faveur.',
      money: `Remboursement de ${formatPrice(partial ? order.product_amount : order.total_amount)} en cours vers votre Mobile Money`,
    };
  }

  if (isDisputed) {
    return {
      kind: 'dispute',
      title: 'Litige en cours',
      message: isSeller
        ? 'Un problème a été signalé sur cette vente. L’équipe DaloaMarket examine le dossier et revient vers vous.'
        : 'Un problème a été signalé sur votre livraison. L’équipe DaloaMarket examine le dossier et revient vers vous.',
      money: isCod || isCashAtShop ? 'Aucun paiement en ligne' : 'Argent bloqué en séquestre jusqu’à la décision',
    };
  }

  if (isSellerUnavailable) {
    return isSeller
      ? {
          kind: 'cancelled',
          title: 'Commande annulée (article indisponible)',
          message: 'Vous avez annulé cette commande car l’article n’est plus disponible.',
          money: isCod || isCashAtShop ? 'Aucun paiement' : 'Acheteur remboursé',
        }
      : {
          kind: 'cancelled',
          title: 'Article indisponible chez le vendeur',
          message: 'Le vendeur ne peut pas honorer la commande.',
          money: isCod || isCashAtShop
            ? 'Rien n’a été débité'
            : `Remboursement de ${formatPrice(order.total_amount)} en cours vers votre Mobile Money`,
        };
  }

  if (isCodRefusal) {
    const COD_REASON_TEXT: Record<string, string> = {
      buyer_unreachable: 'Client injoignable',
      buyer_refused_no_money: 'Pas l’argent sur lui',
      buyer_refused_changed_mind: 'A changé d’avis',
      buyer_fake_location: 'Adresse introuvable',
    };
    const said = COD_REASON_TEXT[reason.replace(/^cod_refus(al:|ed_)/, '')];
    const back = delivery?.return_to_seller
      ? 'Le livreur vous ramène l’article, rien n’est perdu.'
      : 'L’article est remis en vente.';
    return isSeller
      ? {
          kind: 'cancelled',
          title: 'L’acheteur a refusé le colis',
          message: `${said ? `Raison donnée : « ${said} ». ` : ''}${back} Le refus compte dans la note de fiabilité de l’acheteur.`,
          money: 'Aucun paiement',
          contest: true,
        }
      : {
          kind: 'cancelled',
          title: 'Livraison non honorée',
          message: 'Le vendeur a signalé une impossibilité de remise à l’arrivée du colis.',
          money: 'Aucun prélèvement',
        };
  }

  if (isCashAtShop) {
    return isSeller
      ? {
          kind: 'cancelled',
          title: 'Réservation annulée par le client',
          message: 'L’acheteur a annulé sa réservation. L’article a été remis en stock.',
          money: 'Aucun paiement',
        }
      : {
          kind: 'cancelled',
          title: 'Réservation annulée',
          message: 'Votre réservation en boutique a bien été annulée.',
          money: 'Rien n’a été débité',
        };
  }

  if (isCod) {
    return isSeller
      ? {
          kind: 'cancelled',
          title: 'Commande annulée par le client',
          message: 'L’acheteur a annulé sa commande avec paiement à la livraison. L’article est remis en vente.',
          money: 'Aucun paiement',
        }
      : {
          kind: 'cancelled',
          title: 'Commande annulée',
          message: 'La commande a été annulée avant l’envoi du coursier.',
          money: 'Rien n’a été débité',
        };
  }

  if (isSeller) {
    return {
      kind: 'cancelled',
      title: 'Commande annulée par l’acheteur',
      message: 'L’acheteur a annulé sa commande avant l’expédition. L’article a été remis en stock.',
      money: 'Acheteur remboursé',
    };
  }
  return {
    kind: 'cancelled',
    title: isPickup ? 'Réservation annulée' : 'Commande annulée',
    message: 'Votre commande a été annulée.',
    money: `Remboursement de ${formatPrice(order.total_amount)} en cours vers votre Mobile Money`,
  };
}
