import React from 'react';
import { isFestiveSeason } from '../../lib/season';

/**
 * Guirlande lumineuse accrochée sous la barre du haut, pendant les fêtes
 * (1er décembre au 10 janvier). Décor seulement : ne capte aucun clic et
 * s'arrête de clignoter si l'appareil demande moins d'animations.
 */
const BULBS = [
  { x: 16, color: '#E53935', delay: '0s' },
  { x: 48, color: '#FFB300', delay: '0.6s' },
  { x: 80, color: '#43A047', delay: '1.2s' },
  { x: 112, color: '#1E88E5', delay: '0.3s' },
];

const FestiveGarland: React.FC = () => {
  if (!isFestiveSeason()) return null;
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute left-0 right-0 top-full h-[20px] w-full"
      xmlns="http://www.w3.org/2000/svg"
    >
      <style>{`
        .dm-bulb { animation: dm-twinkle 2.4s ease-in-out infinite; }
        @keyframes dm-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
        @media (prefers-reduced-motion: reduce) { .dm-bulb { animation: none; } }
      `}</style>
      <defs>
        <pattern id="dm-garland" width="128" height="20" patternUnits="userSpaceOnUse">
          <path d="M0 1 Q16 9 32 1 T64 1 T96 1 T128 1" fill="none" stroke="#6D4C41" strokeWidth="1.2" />
          {BULBS.map((b) => (
            <g key={b.x}>
              <rect x={b.x - 2} y={4} width={4} height={3} rx={1} fill="#9E9E9E" />
              <ellipse
                className="dm-bulb"
                style={{ animationDelay: b.delay }}
                cx={b.x}
                cy={11.5}
                rx={3.6}
                ry={5}
                fill={b.color}
              />
              <ellipse cx={b.x - 1.2} cy={9.5} rx={1} ry={1.6} fill="#FFFFFF" opacity={0.7} />
            </g>
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="20" fill="url(#dm-garland)" />
    </svg>
  );
};

export default FestiveGarland;
