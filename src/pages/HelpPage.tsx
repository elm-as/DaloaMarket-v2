import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronRight, Mail, Package, Sparkles } from 'lucide-react';
import { useSEO } from '../hooks/useSEO';
import { useSupabase } from '../hooks/useSupabase';
import { supabase } from '../lib/supabase';
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon';
import { FeedbackForm } from '../components/profile/FeedbackForm';
import { CONTACT } from '../content/legalFacts';

// Questions reprises telles quelles de la FAQ : le lien ouvre la bonne réponse.
const TOP_QUESTIONS = [
  'Comment fonctionne le paiement sécurisé ?',
  'Quels moyens de paiement sont acceptés ?',
  'Combien coûte la livraison ?',
  'Que se passe-t-il si le colis est abîmé ou ne correspond pas ?',
  'Puis-je annuler une commande ?',
];

/** Aide (maquette Aide, même ordre que l'app) : commande en cours, questions, parler à quelqu'un, message. */
export default function HelpPage() {
  useSEO("Aide : contacter l'équipe DaloaMarket", {
    description: "Besoin d'aide sur DaloaMarket ? Questions fréquentes, support WhatsApp à Daloa et formulaire de contact.",
    canonical: 'https://daloamarket.com/help',
  });
  const { user } = useSupabase();
  const [activeOrder, setActiveOrder] = useState<{ id: string; title: string } | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('orders')
      .select('id, listing:listings(title)')
      .eq('buyer_id', user.id)
      .in('status', ['paid', 'funded', 'in_transit'])
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data }) => {
        const o = (data as any[] | null)?.[0];
        if (o) setActiveOrder({ id: o.id, title: o.listing?.title || 'Votre commande' });
      });
  }, [user]);

  const card = 'rounded-2xl border border-gray-200 bg-white';

  return (
    <div className="min-h-screen bg-[#F8F9FA] px-4 pb-28 pt-4 lg:pb-12">
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="text-2xl font-extrabold text-gray-900">Aide</h1>

        {activeOrder && (
          <Link to={`/suivi/${activeOrder.id}`} className="flex items-center gap-3 rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] p-4">
            <Package className="h-5 w-5 shrink-0 text-[#E65100]" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold text-gray-900">Un souci avec la commande en cours ?</span>
              <span className="block truncate text-[13px] text-gray-700">{activeOrder.title} · ouvrir le suivi</span>
            </span>
            <ChevronRight className="h-4 w-4 text-gray-500" />
          </Link>
        )}

        <section>
          <p className="mb-2 px-1 text-xs font-bold tracking-wide text-gray-500">QUESTIONS FRÉQUENTES</p>
          <div className={`divide-y divide-gray-100 overflow-hidden ${card}`}>
            {TOP_QUESTIONS.map((q) => (
              <Link key={q} to={`/faq?q=${encodeURIComponent(q)}`} className="flex min-h-[52px] items-center gap-3 px-4 py-2.5 hover:bg-gray-50">
                <span className="flex-1 text-[15px] text-gray-900">{q}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
              </Link>
            ))}
            <Link to="/faq" className="flex min-h-[48px] items-center px-4 text-sm font-semibold text-[#E65100] hover:bg-gray-50">
              Toutes les questions
            </Link>
          </div>
        </section>

        <div className={`${card} p-4`}>
          <p className="text-[15px] font-bold text-gray-900">Parler à quelqu’un</p>
          <p className="text-[13px] text-gray-600">Une vraie personne de l’équipe, ici à Daloa.</p>
          <a
            href={`${CONTACT.whatsappHref}?text=${encodeURIComponent('Bonjour Support DaloaMarket')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex h-[54px] items-center justify-center gap-2 rounded-2xl bg-[#25D366] text-base font-bold text-white hover:bg-[#20BA5C]"
          >
            <WhatsAppIcon size={20} className="fill-current" />
            Écrire sur WhatsApp
          </a>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <a href={`mailto:${CONTACT.support}?subject=Assistance%20DaloaMarket`} className={`${card} flex min-h-[84px] flex-col items-center justify-center gap-1 p-2 text-center`}>
            <Mail className="h-5 w-5 text-[#E65100]" />
            <span className="text-xs font-semibold text-gray-900">E-mail</span>
          </a>
          <Link to="/how-it-works" className={`${card} flex min-h-[84px] flex-col items-center justify-center gap-1 p-2 text-center`}>
            <BookOpen className="h-5 w-5 text-[#E65100]" />
            <span className="text-xs font-semibold text-gray-900">Comment ça marche</span>
          </Link>
          <a href="https://tuto.daloamarket.com" target="_blank" rel="noopener noreferrer" className={`${card} flex min-h-[84px] flex-col items-center justify-center gap-1 p-2 text-center`}>
            <Sparkles className="h-5 w-5 text-[#E65100]" />
            <span className="text-xs font-semibold text-gray-900">Guide vendeur</span>
          </a>
        </div>

        {user ? (
          <div className={`${card} p-4`}>
            <p className="mb-3 text-[15px] font-bold text-gray-900">Nous écrire</p>
            {sent ? (
              <p className="text-sm text-emerald-700">Merci, votre message est bien arrivé. L’équipe vous répond au plus vite.</p>
            ) : (
              <FeedbackForm userId={user.id} onSuccess={() => setSent(true)} />
            )}
          </div>
        ) : (
          <p className="text-center text-[13px] text-gray-600">
            <Link to="/login" state={{ from: '/help' }} className="font-semibold text-[#E65100]">Connectez-vous</Link> pour nous écrire depuis le site, ou utilisez WhatsApp.
          </p>
        )}

        <div className="flex justify-center gap-5 pt-2 text-[13px] text-gray-500">
          <Link to="/terms" className="hover:text-gray-900">Conditions</Link>
          <Link to="/privacy" className="hover:text-gray-900">Confidentialité</Link>
          <Link to="/about" className="hover:text-gray-900">À propos</Link>
        </div>
      </div>
    </div>
  );
}
