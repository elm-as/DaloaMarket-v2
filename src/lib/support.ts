// Contact du service client, utilisé partout où l'utilisateur peut se retrouver bloqué.
export const SUPPORT_WHATSAPP_NUMBER = '2250704163361';

/** Lien WhatsApp vers le support, avec un message pré-rempli si fourni. */
export function supportWhatsAppUrl(message?: string): string {
  const base = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/** Robot WhatsApp : même numéro que le support. Le message part déjà écrit (« frigo », « vendre », « menu »). */
export const whatsAppBotUrl = (message = 'menu') => supportWhatsAppUrl(message);
