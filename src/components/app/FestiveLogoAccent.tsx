import React from 'react';
import { motion } from 'framer-motion';
import { isFestiveSeason } from '../../lib/season';

/**
 * Petit sapin posé sur le logo pendant les fêtes (15 décembre au 6 janvier).
 * Aucun texte, aucune action : juste un clin d'œil qui disparaît tout seul après la saison.
 */
const FestiveLogoAccent: React.FC = () => {
  if (!isFestiveSeason()) return null;
  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute -top-1 -right-1 text-[13px] leading-none select-none"
      initial={{ scale: 0, rotate: -30 }}
      animate={{ scale: 1, rotate: [0, -12, 10, 0] }}
      transition={{ delay: 0.4, duration: 0.8, ease: 'easeOut' }}
    >
      🎄
    </motion.span>
  );
};

export default FestiveLogoAccent;
