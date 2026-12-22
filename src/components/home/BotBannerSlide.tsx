import React from 'react';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';
import type { WebPromoBanner } from './promoBannerConfig';

interface BotBannerSlideProps {
  banner: WebPromoBanner;
  index: number;
  total: number;
  onSelect: (banner: WebPromoBanner) => void;
}

/**
 * Affiche du bot WhatsApp : les textes à gauche, une vraie conversation à droite.
 * Dessinée pour le carrousel, donc sans le voile sombre des affiches photo.
 */
export const BotBannerSlide: React.FC<BotBannerSlideProps> = ({ banner, index, total, onSelect }) => (
  <div
    role="group"
    aria-roledescription="slide"
    aria-label={`${index + 1} sur ${total}`}
    className="w-full shrink-0 snap-center"
  >
    <button
      type="button"
      onClick={() => onSelect(banner)}
      className="group flex h-48 sm:h-56 lg:h-[252px] w-full items-center gap-2 bg-[#087A4C] pl-4 pr-2 text-left sm:gap-6 sm:px-16"
      style={{ backgroundImage: 'url(/assets/motif-blanc-1.svg)', backgroundSize: '190px' }}
    >
      <div className="flex min-w-0 flex-1 flex-col items-start">
        {banner.badge_text && (
          <span className="mb-2 rounded-full bg-[#FFC15E] px-2.5 py-0.5 text-[10px] font-extrabold text-[#3B2300]">
            {banner.badge_text}
          </span>
        )}
        <h3 className="line-clamp-3 text-base min-[360px]:text-lg font-black !leading-[1.12] text-white sm:text-2xl lg:text-[32px]">
          {banner.title}
        </h3>
        {banner.subtitle && (
          <p className="mt-1.5 line-clamp-2 text-xs font-medium leading-snug text-white sm:text-sm lg:text-base">
            {banner.subtitle}
          </p>
        )}
        <span className="mt-3 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#075E3B] transition-colors group-hover:bg-[#E7F8EE] sm:px-4 sm:py-2 sm:text-sm">
          <WhatsAppIcon size={16} className="h-4 w-4 shrink-0" />
          Écrire au bot
        </span>
      </div>
      <img
        src="/assets/bot-conversation-1.png"
        alt="Exemple : « Je cherche un frigo », le bot répond avec trois frigos, « Je le prends »"
        width={800}
        height={600}
        className="w-[52%] max-w-[212px] shrink-0 sm:h-[88%] sm:w-auto sm:max-w-none"
      />
    </button>
  </div>
);
