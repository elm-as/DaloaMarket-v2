import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';
import { formatPrice } from '../../lib/utils';
import { expressShareUrl, type ExpressPayer } from '../../lib/express';

export interface ExpressSuccessCardProps {
  orderId: string;
  deliveryFee: number;
  pickupOtp: string;
  deliveryOtp: string;
  senderName: string;
  recipientName: string;
  recipientPhone: string;
  pickupDistrict: string;
  dropoffDistrict: string;
  payerRole: ExpressPayer;
}

/** Après la demande : votre code, puis le code à envoyer à la personne qui reçoit. */
export const ExpressSuccessCard: React.FC<ExpressSuccessCardProps> = ({
  orderId,
  deliveryFee,
  pickupOtp,
  deliveryOtp,
  senderName,
  recipientName,
  recipientPhone,
  pickupDistrict,
  dropoffDistrict,
  payerRole,
}) => {
  const price = formatPrice(deliveryFee);
  const who = recipientName || 'la personne qui reçoit';

  return (
    <div className="mx-auto max-w-xl space-y-3 px-4 pb-10 pt-6">
      <div className="flex items-start gap-3 pb-2">
        <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-600" />
        <div>
          <h1 className="text-[22px] font-extrabold leading-tight text-gray-900">Demande envoyée aux livreurs</h1>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[15px] text-gray-600">
            {pickupDistrict} <ArrowRight aria-label="vers" className="h-4 w-4" /> {dropoffDistrict}
          </p>
          <p className="mt-0.5 text-[15px] text-gray-600">
            {payerRole === 'sender'
              ? `Préparez ${price} en espèces pour le départ.`
              : `${price} à payer en espèces à l’arrivée.`}
          </p>
        </div>
      </div>

      <section className="rounded-2xl bg-white p-5">
        <h2 className="text-[17px] font-bold text-gray-900">1. Votre code</h2>
        <p className="mt-2 text-[34px] font-extrabold tracking-[0.18em] text-gray-900 tabular-nums">{pickupOtp}</p>
        <p className="mt-1 text-[15px] text-gray-600">Donnez-le au livreur quand il prend le colis.</p>
      </section>

      <section className="rounded-2xl bg-white p-5">
        <h2 className="text-[17px] font-bold text-gray-900">2. Le code de {who}</h2>
        <p className="mt-2 text-[34px] font-extrabold tracking-[0.18em] text-gray-900 tabular-nums">{deliveryOtp}</p>
        <p className="mt-1 text-[15px] text-gray-600">Sans ce code, le livreur ne peut pas terminer la livraison.</p>
        <a
          href={expressShareUrl({ phone: recipientPhone, recipientName, senderName, deliveryOtp, orderId, payer: payerRole, price })}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#128C4B] text-[15px] font-bold text-white no-underline"
        >
          <WhatsAppIcon size={20} className="" /> Lui envoyer le code
        </a>
      </section>

      <Link
        to={`/suivi/${orderId}`}
        className="flex h-[52px] w-full items-center justify-center rounded-2xl border border-gray-200 bg-white text-[15px] font-semibold text-gray-900 no-underline"
      >
        Suivre le colis
      </Link>
    </div>
  );
};
