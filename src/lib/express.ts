/** Envoyer un colis : règles et textes communs aux écrans du site (mêmes que l'application). */

export type ExpressPayer = 'sender' | 'recipient';

/** Numéro ivoirien à 10 chiffres, avec ou sans +225. Renvoie null si le numéro n'est pas valable. */
export function cleanIvorianPhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 15 && digits.startsWith('00225')) digits = digits.slice(5);
  if (digits.length === 13 && digits.startsWith('225')) digits = digits.slice(3);
  return /^(0[157]|2[157])\d{8}$/.test(digits) ? digits : null;
}

export function expressErrorMessage(reason?: string | null): string {
  if (reason === 'unauthenticated') return 'Votre session a expiré. Reconnectez-vous, votre saisie est gardée.';
  return 'La demande n’est pas partie. Vérifiez votre connexion et réessayez.';
}

/** Message WhatsApp envoyé à la personne qui reçoit le colis. */
export function expressShareUrl(p: {
  phone: string;
  recipientName: string;
  senderName: string;
  deliveryOtp: string;
  orderId: string;
  payer: ExpressPayer;
  price: string;
}): string {
  const text = [
    `Bonjour${p.recipientName ? ` ${p.recipientName}` : ''}, ${p.senderName ? `${p.senderName} vous envoie` : 'on vous envoie'} un colis avec DaloaMarket.`,
    '',
    `Votre code : *${p.deliveryOtp}*`,
    'Donnez-le au livreur seulement quand vous avez le colis en main.',
    '',
    p.payer === 'recipient' ? `Livraison à payer au livreur : ${p.price}.` : 'Vous n’avez rien à payer au livreur.',
    '',
    `Suivre le colis : https://daloamarket.com/suivi/${p.orderId}`,
  ].join('\n');
  const phone = cleanIvorianPhone(p.phone);
  return `https://wa.me/${phone ? `225${phone}` : ''}?text=${encodeURIComponent(text)}`;
}
