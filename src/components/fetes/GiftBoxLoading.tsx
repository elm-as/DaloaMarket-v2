import React from 'react';
import { GIFT_PAPERS } from '../../lib/gifts';

/** Chargement des cadeaux : la forme d'un paquet, en couleurs pâles, qui respire. Jamais un écran vide. */
export const GiftBoxLoading: React.FC<{ index: number }> = ({ index }) => {
  const p = GIFT_PAPERS[index % 5];
  return (
    <div aria-hidden className="aspect-[4/5] opacity-60">
      <div className="relative h-full w-full animate-pulse" style={{ animationDelay: `${index * 120}ms` }}>
        <div className="absolute inset-x-[5%] bottom-3 top-[26%] overflow-hidden rounded-b-xl rounded-t-md" style={{ backgroundColor: p.paper }}>
          <div className="absolute inset-y-0 left-1/2 w-[13%] -translate-x-1/2" style={{ backgroundColor: p.ribbon }} />
          <div className="absolute inset-x-0 top-[38%] h-[11%]" style={{ backgroundColor: p.ribbon }} />
        </div>
        <div className="absolute inset-x-0 top-10 h-[14%] overflow-hidden rounded-lg" style={{ backgroundColor: p.lid }}>
          <div className="absolute inset-y-0 left-1/2 w-[14%] -translate-x-1/2" style={{ backgroundColor: p.ribbon }} />
        </div>
      </div>
    </div>
  );
};
