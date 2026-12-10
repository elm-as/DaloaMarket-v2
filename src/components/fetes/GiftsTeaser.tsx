import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { festivePhase } from '../../lib/season';
import { GIFT_PAPERS } from '../../lib/gifts';

/** Accueil, pendant les fêtes : trois petits paquets qui mènent à /fetes. */
export const GiftsTeaser: React.FC = () => {
  if (!festivePhase()) return null;
  return (
    <Link
      to="/fetes"
      className="flex items-center gap-3 rounded-[18px] border border-gray-200 bg-white p-3.5 hover:bg-gray-50"
    >
      <span aria-hidden className="flex shrink-0 items-end gap-1">
        {GIFT_PAPERS.slice(0, 3).map((p, i) => (
          <span
            key={i}
            className="relative block rounded-[5px]"
            style={{ backgroundColor: p.paper, width: 22 + i * 4, height: 24 + i * 5, border: p.paper === '#FFFFFF' ? '1px solid #E5E7EB' : undefined }}
          >
            <span className="absolute inset-y-0 left-1/2 w-[4px] -translate-x-1/2" style={{ backgroundColor: p.ribbon }} />
            <span className="absolute inset-x-0 top-[35%] h-[4px]" style={{ backgroundColor: p.ribbon }} />
          </span>
        ))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold text-gray-900">Les cadeaux du jour</span>
        <span className="block text-[13px] text-gray-600">12 paquets à déballer, nouveaux chaque matin</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-gray-400" />
    </Link>
  );
};
