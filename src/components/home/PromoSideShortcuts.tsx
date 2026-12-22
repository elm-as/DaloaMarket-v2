import React from 'react';
import { ArrowRight, Bike, TrendingUp } from 'lucide-react';
import { DELIVERY_MIN } from '../../lib/delivery';
import { formatPrice } from '../../lib/utils';

interface PromoSideShortcutsProps {
  onOpenExpress: () => void;
  onOpenBoost: () => void;
}

const card =
  'group flex flex-1 items-center gap-4 rounded-2xl border border-gray-200 bg-white px-5 text-left hover:border-[#FF9800] transition-colors';

/** Ordinateur, à côté des affiches : deux raccourcis sobres. */
export const PromoSideShortcuts: React.FC<PromoSideShortcutsProps> = ({ onOpenExpress, onOpenBoost }) => (
  <div className="hidden lg:flex lg:col-span-4 flex-col gap-3 h-[252px]">
    <button type="button" onClick={onOpenExpress} className={card}>
      <Bike className="h-6 w-6 shrink-0 text-[#E65100]" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold text-gray-900">Envoyer un colis</span>
        <span className="block text-sm text-gray-600">Un livreur passe le prendre, dès {formatPrice(DELIVERY_MIN)}</span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-gray-400 group-hover:text-[#E65100]" />
    </button>
    <button type="button" onClick={onOpenBoost} className={card}>
      <TrendingUp className="h-6 w-6 shrink-0 text-[#E65100]" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold text-gray-900">Booster mes annonces</span>
        <span className="block text-sm text-gray-600">Vos articles en tête de liste</span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-gray-400 group-hover:text-[#E65100]" />
    </button>
  </div>
);
