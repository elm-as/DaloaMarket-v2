import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useSupabase } from '../../hooks/useSupabase';
import { festiveKey, festivePhase, festiveYear } from '../../lib/season';
import { ConfettiBurst } from '../ui/ConfettiBurst';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';

const CLOSED_KEY = 'dm_festive_card_closed';
const SITE = 'https://daloamarket.com';

/** Boules de Noël suspendues (décor à droite de la carte). */
const Baubles: React.FC = () => (
  <svg aria-hidden viewBox="0 0 96 88" className="h-[88px] w-24 shrink-0">
    {[
      { x: 20, len: 30, r: 11, c: '#E53935' },
      { x: 50, len: 46, r: 13, c: '#43A047' },
      { x: 78, len: 22, r: 10, c: '#FFB300' },
    ].map((b) => (
      <g key={b.x}>
        <line x1={b.x} y1={0} x2={b.x} y2={b.len} stroke="#BDBDBD" strokeWidth={1} />
        <rect x={b.x - 3} y={b.len - 1} width={6} height={4} rx={1} fill="#9E9E9E" />
        <circle cx={b.x} cy={b.len + 3 + b.r} r={b.r} fill={b.c} />
        <path
          d={`M${b.x - b.r + 2} ${b.len + 3 + b.r} Q${b.x} ${b.len + b.r + 9} ${b.x + b.r - 2} ${b.len + 3 + b.r}`}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={0.6}
          strokeWidth={1.5}
        />
        <circle cx={b.x - b.r / 3} cy={b.len + 3 + b.r / 1.6} r={b.r / 4} fill="#FFFFFF" opacity={0.55} />
      </g>
    ))}
  </svg>
);

/** Grande année en chiffres, avec étincelles (décor du Nouvel An). */
const YearBadge: React.FC<{ year: number }> = ({ year }) => (
  <div aria-hidden className="relative flex h-[88px] w-24 shrink-0 items-center justify-center">
    <span className="text-[34px] font-black tracking-tight text-[#FF9800]">{year}</span>
    <span className="absolute left-1 top-3 text-lg text-[#FFB300]">✦</span>
    <span className="absolute bottom-4 right-0 text-sm text-[#E53935]">✦</span>
    <span className="absolute right-3 top-1 text-xs text-[#43A047]">✦</span>
  </div>
);

/**
 * Carte de vœux de l'accueil pendant les fêtes : « Joyeux Noël » jusqu'au
 * 26 décembre, puis « Bonne année 2027 ». Au prénom de la personne connectée,
 * à partager sur WhatsApp. Fermée, elle ne revient qu'à la phase suivante.
 */
export const FestiveGreetingCard: React.FC = () => {
  const { userProfile } = useSupabase();
  const phase = festivePhase();
  const key = festiveKey();
  const [closed, setClosed] = useState(() => {
    try {
      return localStorage.getItem(CLOSED_KEY) === key;
    } catch {
      return false;
    }
  });
  if (!phase || closed) return null;

  const year = festiveYear();
  const first = (userProfile?.full_name || '').trim().split(/\s+/)[0];
  const isNoel = phase === 'noel';
  const title = isNoel
    ? first ? `Joyeux Noël, ${first} !` : 'Joyeux Noël !'
    : first ? `Bonne année ${year}, ${first} !` : `Bonne année ${year} !`;
  const text = isNoel
    ? 'Toute l’équipe DaloaMarket vous souhaite de belles fêtes en famille. Merci de faire vivre le commerce de Daloa avec nous.'
    : `Santé, réussite et bonnes affaires pour ${year}. Merci d’avoir acheté et vendu à Daloa avec nous cette année.`;
  const share = isNoel
    ? `Joyeux Noël ! 🎄 Je vous souhaite de belles fêtes en famille. À Daloa, on achète et on vend sur DaloaMarket : ${SITE}`
    : `Bonne année ${year} ! 🎉 Santé, réussite et bonnes affaires. À Daloa, on achète et on vend sur DaloaMarket : ${SITE}`;

  const close = () => {
    try {
      localStorage.setItem(CLOSED_KEY, key);
    } catch {
      /* stockage indisponible : la carte se ferme pour cette visite */
    }
    setClosed(true);
  };

  return (
    <div className="relative overflow-hidden rounded-[18px] border border-[#FFE0B2] bg-[#FFF8EE] p-4 lg:p-5">
      {!isNoel && <ConfettiBurst count={30} />}
      <button
        type="button"
        onClick={close}
        className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full text-gray-500 hover:bg-white"
        aria-label="Fermer la carte de vœux"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-center gap-3 pr-6">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-wide text-[#E65100]">{isNoel ? 'NOËL À DALOA' : `NOUVEL AN ${year}`}</p>
          <h2 className="mt-0.5 text-xl font-extrabold leading-tight text-gray-900 lg:text-2xl">{title}</h2>
          <p className="mt-1 text-[14px] leading-snug text-gray-700">{text}</p>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(share)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-900 hover:bg-gray-50"
          >
            <WhatsAppIcon size={18} className="fill-[#25D366]" />
            Envoyer mes vœux
          </a>
        </div>
        {isNoel ? <Baubles /> : <YearBadge year={year} />}
      </div>
    </div>
  );
};
