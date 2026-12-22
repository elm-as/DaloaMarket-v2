import React from 'react';
import { Link } from 'react-router-dom';
import { Bike, Gift } from 'lucide-react';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';
import { festivePhase } from '../../lib/season';
import { whatsAppBotUrl } from '../../lib/support';

const TILE =
  'flex min-w-0 flex-1 flex-col items-center gap-2 rounded-[18px] bg-white px-1 py-3 text-center text-[13px] font-semibold leading-tight text-gray-900 no-underline hover:bg-gray-50 lg:flex-row lg:gap-3 lg:px-4 lg:text-left lg:text-[15px]';
const ICON = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full';

/**
 * Accueil : une seule rangée de raccourcis (cadeaux pendant les fêtes, colis,
 * robot WhatsApp) à la place des cartes empilées. Même rangée que l'application.
 */
export const HomeShortcuts: React.FC = () => (
  <nav aria-label="Raccourcis" className="flex gap-2 lg:gap-4">
    {festivePhase() && (
      <Link to="/fetes" className={TILE}>
        <span className={`${ICON} bg-[#FEF2F2] text-[#DC2626]`}><Gift aria-hidden className="h-[22px] w-[22px]" /></span>
        Cadeaux du jour
      </Link>
    )}
    <Link to="/express" className={`${TILE} lg:hidden`}>
      <span className={`${ICON} bg-[#FFF4E6] text-[#E65100]`}><Bike aria-hidden className="h-[22px] w-[22px]" /></span>
      Envoyer un colis
    </Link>
    <a href={whatsAppBotUrl()} target="_blank" rel="noopener noreferrer" className={TILE}>
      <span className={`${ICON} bg-[#E9F7EF] text-[#128C4B]`}><WhatsAppIcon size={22} className="" /></span>
      Chercher sur WhatsApp
    </a>
  </nav>
);
