import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WifiOff, Check, Sparkles, X } from 'lucide-react';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useAppUpdate } from '../../hooks/useAppUpdate';
import { haptic } from '../../lib/haptics';

/**
 * Une seule pastille d'état à la fois, en bas de l'écran, pour ne pas charger l'interface.
 * Priorité : pas de connexion > connexion rétablie > nouvelle version.
 */
const StatusPill: React.FC = () => {
  const network = useNetworkStatus();
  const updateAvailable = useAppUpdate();
  const [updateDismissed, setUpdateDismissed] = useState(false);

  const kind =
    network === 'offline'
      ? 'offline'
      : network === 'reconnected'
        ? 'reconnected'
        : updateAvailable && !updateDismissed
          ? 'update'
          : null;

  const reload = () => {
    haptic('medium');
    window.location.reload();
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[70] flex justify-center px-4 bottom-[calc(70px+env(safe-area-inset-bottom,0px))] md:bottom-6"
      aria-live="polite"
    >
      <AnimatePresence mode="wait">
        {kind && (
          <motion.div
            key={kind}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            role="status"
            className={`pointer-events-auto flex items-center gap-2.5 rounded-full py-2 pl-3.5 shadow-lg text-[13px] font-medium ${
              kind === 'offline'
                ? 'bg-white text-gray-900 border border-amber-200 pr-4'
                : kind === 'reconnected'
                  ? 'bg-emerald-600 text-white pr-4'
                  : 'bg-white text-gray-900 border border-gray-200 pr-1.5'
            }`}
          >
            {kind === 'offline' && (
              <>
                <WifiOff className="h-4 w-4 shrink-0 text-amber-700" strokeWidth={2} />
                <span>Pas de connexion. Vérifiez vos données mobiles.</span>
              </>
            )}
            {kind === 'reconnected' && (
              <>
                <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                <span>Connexion rétablie</span>
              </>
            )}
            {kind === 'update' && (
              <>
                <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-primary)]" strokeWidth={2} />
                <span>Nouvelle version disponible</span>
                <button
                  onClick={reload}
                  className="rounded-full px-3 py-1.5 text-[12px] font-semibold text-white active:scale-95 transition-transform"
                  style={{ background: 'var(--color-primary)' }}
                >
                  Mettre à jour
                </button>
                <button
                  onClick={() => setUpdateDismissed(true)}
                  aria-label="Plus tard"
                  className="rounded-full p-1.5 text-gray-400 hover:text-gray-700"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default StatusPill;
