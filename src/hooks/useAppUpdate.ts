import { useEffect, useState } from 'react';

const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * Détecte qu'une nouvelle version du site a été déployée pendant que
 * l'utilisateur garde le PWA ouvert. On compare l'identifiant de build
 * embarqué dans le JS avec /version.json (généré au build, jamais mis en cache).
 * Vérifie au retour sur l'app et toutes les 30 min.
 */
export function useAppUpdate(): boolean {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (import.meta.env.DEV || available) return;

    let cancelled = false;
    const check = async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const { build } = (await res.json()) as { build?: string };
        if (!cancelled && build && build !== __APP_BUILD_ID__) setAvailable(true);
      } catch {
        // Réseau instable : on réessaiera plus tard.
      }
    };

    const interval = window.setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', check);
    };
  }, [available]);

  return available;
}
