import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { isFestiveSeason } from '../../lib/season';

const BRAND_COLORS = ['#FF7F00', '#FFA726', '#10B981', '#FBBF24'];
const FESTIVE_COLORS = ['#DC2626', '#16A34A', '#F59E0B', '#FF7F00', '#FDE68A'];

/**
 * Petite explosion de confettis, une seule fois, autour d'un élément.
 * Couleurs de fête du 15 décembre au 6 janvier. Rien si l'utilisateur
 * a demandé moins d'animations dans son téléphone.
 */
export const ConfettiBurst: React.FC<{ count?: number }> = ({ count = 26 }) => {
  const reduceMotion = useReducedMotion();
  const pieces = useMemo(() => {
    const colors = isFestiveSeason() ? FESTIVE_COLORS : BRAND_COLORS;
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const distance = 60 + Math.random() * 70;
      return {
        id: i,
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance - 30,
        fall: 50 + Math.random() * 60,
        rotate: Math.random() * 540 - 270,
        size: 5 + Math.random() * 4,
        round: Math.random() > 0.6,
        color: colors[i % colors.length],
        delay: Math.random() * 0.08,
      };
    });
  }, [count]);

  if (reduceMotion) return null;

  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0" aria-hidden>
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute block"
          style={{
            width: p.size,
            height: p.round ? p.size : p.size * 0.45,
            borderRadius: p.round ? '50%' : 2,
            background: p.color,
          }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.6 }}
          animate={{
            x: [0, p.x, p.x * 1.1],
            y: [0, p.y, p.y + p.fall],
            opacity: [1, 1, 0],
            rotate: p.rotate,
            scale: 1,
          }}
          transition={{ duration: 1.4, delay: p.delay, ease: [0.22, 0.9, 0.3, 1], times: [0, 0.45, 1] }}
        />
      ))}
    </div>
  );
};

export default ConfettiBurst;
