import React from 'react';
import { Gift, Phone } from 'lucide-react';
import { formatCiPhone } from '../../lib/gifts';

/** Commande « Offrir » : à qui va le cadeau, adapté à chaque rôle. */
export const GiftOrderCard: React.FC<{
  order: { is_gift?: boolean; recipient_name?: string | null; recipient_phone?: string | null; gift_message?: string | null };
  role: 'buyer' | 'seller' | 'driver';
}> = ({ order, role }) => {
  if (!order.is_gift) return null;
  const name = order.recipient_name || 'la personne';
  const text =
    role === 'buyer'
      ? `Livré à ${name}. Le livreur l'appelle et ne parle pas du prix.`
      : role === 'seller'
        ? 'Ne glissez ni facture ni prix dans le colis.'
        : `Déjà payé. Appelez ${name}, pas l'acheteur, et ne parlez pas du prix.`;
  return (
    <div className="space-y-2 rounded-[18px] border border-[#FFE0B2] bg-[#FFF4E6] p-4">
      <div className="flex items-start gap-3">
        <Gift className="mt-0.5 h-5 w-5 shrink-0 text-[#E65100]" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-gray-900">Cadeau pour {name}</p>
          <p className="text-[13px] text-gray-700">{text}</p>
          {role === 'buyer' && order.gift_message && (
            <p className="mt-1 text-[13px] italic text-gray-700">« {order.gift_message} »</p>
          )}
        </div>
      </div>
      {role !== 'seller' && order.recipient_phone && (
        <a
          href={`tel:${order.recipient_phone}`}
          className="flex h-10 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white text-[13px] font-semibold text-gray-900 hover:bg-gray-50"
        >
          <Phone className="h-4 w-4" /> {role === 'driver' ? `Appeler ${name}` : formatCiPhone(order.recipient_phone)}
        </a>
      )}
    </div>
  );
};
