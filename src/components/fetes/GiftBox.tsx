import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { formatPrice } from '../../lib/utils';
import { GIFT_HINTS, GIFT_PAPERS, giftShareText, type DailyGift } from '../../lib/gifts';
import { ConfettiBurst } from '../ui/ConfettiBurst';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';
import { haptic } from '../../lib/haptics';

/** Le nœud du ruban, posé sur le couvercle. */
const Bow: React.FC<{ color: string }> = ({ color }) => (
  <svg aria-hidden viewBox="0 0 80 40" className="absolute -top-[30px] left-1/2 h-10 w-20 -translate-x-1/2">
    <path d="M40 30 C24 6 4 8 8 22 C11 32 28 32 40 30 Z" fill={color} stroke="rgba(0,0,0,0.12)" />
    <path d="M40 30 C56 6 76 8 72 22 C69 32 52 32 40 30 Z" fill={color} stroke="rgba(0,0,0,0.12)" />
    <circle cx="40" cy="30" r="6" fill={color} stroke="rgba(0,0,0,0.15)" />
  </svg>
);

/**
 * Un cadeau du jour : emballé, il donne seulement un indice. Un tap le déballe
 * (le couvercle s'envole, le papier s'efface) et montre l'article et son prix.
 */
export const GiftBox: React.FC<{
  gift: DailyGift;
  index: number;
  opened: boolean;
  onOpen: (id: string) => void;
}> = ({ gift, index, opened, onOpen }) => {
  const reduce = useReducedMotion();
  const [opening, setOpening] = useState(false);
  const [justOpened, setJustOpened] = useState(false);
  const p = GIFT_PAPERS[index % GIFT_PAPERS.length];
  const hint = (gift.category && GIFT_HINTS[gift.category]) || 'Pour quelqu’un de bien';
  const price = formatPrice(gift.price);

  const unwrap = () => {
    if (opening || opened) return;
    haptic('success');
    if (reduce) {
      onOpen(gift.id);
      return;
    }
    setOpening(true);
  };

  return (
    <div className="relative aspect-[4/5]">
      <AnimatePresence>
        {!opened && (
          <motion.button
            key="wrapped"
            type="button"
            onClick={unwrap}
            aria-label={`Déballer le cadeau ${index + 1} : ${hint}`}
            className="group absolute inset-0 flex flex-col items-center justify-end pb-3 pt-10 outline-none"
            whileHover={reduce || opening ? undefined : { rotate: [0, -3, 3, -2, 0], transition: { duration: 0.5 } }}
            exit={{ opacity: 0 }}
          >
            <div className="relative h-full w-full">
              {/* Couvercle */}
              <motion.div
                className="absolute inset-x-0 top-0 z-10 h-[18%] rounded-lg shadow-sm"
                style={{ backgroundColor: p.lid }}
                animate={opening ? { y: -140, rotate: -28, opacity: 0 } : { y: 0, rotate: 0, opacity: 1 }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
              >
                <div className="absolute inset-y-0 left-1/2 w-[14%] -translate-x-1/2" style={{ backgroundColor: p.ribbon }} />
                <Bow color={p.ribbon} />
              </motion.div>
              {/* Boîte */}
              <motion.div
                className="absolute inset-x-[5%] bottom-0 top-[15%] overflow-hidden rounded-b-xl rounded-t-md shadow-md"
                style={{
                  backgroundColor: p.paper,
                  backgroundImage: `radial-gradient(${p.dots} 18%, transparent 19%)`,
                  backgroundSize: '18px 18px',
                  border: p.paper === '#FFFFFF' ? '1px solid #E5E7EB' : undefined,
                }}
                animate={opening ? { scale: 0.85, opacity: 0, y: 20 } : { scale: 1, opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: opening ? 0.3 : 0 }}
                onAnimationComplete={() => {
                  if (opening) {
                    setJustOpened(true);
                    onOpen(gift.id);
                  }
                }}
              >
                <div className="absolute inset-y-0 left-1/2 w-[13%] -translate-x-1/2" style={{ backgroundColor: p.ribbon }} />
                <div className="absolute inset-x-0 top-[38%] h-[11%]" style={{ backgroundColor: p.ribbon }} />
                {/* Étiquette */}
                <div className="absolute bottom-3 left-1/2 w-[82%] -translate-x-1/2 rotate-[-3deg] rounded-md bg-white px-2 py-1.5 text-center shadow-sm">
                  <p className="truncate text-[12px] font-bold text-gray-900">{hint}</p>
                  <p className="text-[11px] font-semibold text-[#E65100]">Touchez pour ouvrir</p>
                </div>
              </motion.div>
            </div>
          </motion.button>
        )}
      </AnimatePresence>

      {opened && (
        <motion.div
          initial={justOpened ? { scale: 0.6, opacity: 0, rotate: -5 } : false}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 240, damping: 16 }}
          className="absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white"
        >
          {justOpened && <ConfettiBurst count={22} />}
          <Link to={`/listings/${gift.id}`} className="relative block min-h-0 flex-1 bg-[#FFF4E6]">
            {/* Dessous tant que la photo n'est pas arrivée : jamais un carré vide. */}
            <span aria-hidden className="absolute inset-0 flex items-center justify-center"><Gift className="h-9 w-9 text-[#FF9800]" /></span>
            {gift.photo && <img src={gift.photo} alt={gift.title} className="relative h-full w-full object-cover text-transparent" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
            <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-bold text-[#E65100]">🎁 {hint}</span>
          </Link>
          <div className="space-y-1.5 p-2.5">
            <Link to={`/listings/${gift.id}`} className="line-clamp-2 text-[13px] font-semibold leading-snug text-gray-900 hover:underline">
              {gift.title}
            </Link>
            <p className="text-[16px] font-black text-gray-900">
              {price}
              {gift.original_price && gift.original_price > gift.price && (
                <span className="ml-1.5 text-[12px] font-medium text-gray-400 line-through">{formatPrice(gift.original_price)}</span>
              )}
            </p>
            <div className="flex gap-1.5">
              {/* « Offrir » : on l'achète et on le fait livrer à quelqu'un. « Partager » envoie juste l'idée. */}
              <Link
                to={`/checkout/${gift.id}?cadeau=1`}
                className="flex h-10 flex-1 items-center justify-center rounded-xl bg-[#FF9800] text-[13px] font-bold text-white hover:bg-[#FB8C00]"
                aria-label={`Offrir ${gift.title} à quelqu'un`}
              >
                Offrir
              </Link>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(giftShareText(gift, price))}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white text-[13px] font-semibold text-gray-900 hover:bg-gray-50"
                aria-label={`Partager ${gift.title} sur WhatsApp`}
              >
                <WhatsAppIcon size={15} className="fill-[#25D366]" />
                Partager
              </a>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
};
