import { useEffect, useRef, useState } from 'react';

export type NetworkState = 'online' | 'offline' | 'reconnected';

/**
 * Suit la connexion du téléphone.
 * 'reconnected' dure quelques secondes après le retour du réseau, pour rassurer.
 */
export function useNetworkStatus(reconnectedMs = 2500): NetworkState {
  const [state, setState] = useState<NetworkState>(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online',
  );
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const goOffline = () => {
      window.clearTimeout(timer.current);
      setState('offline');
    };
    const goOnline = () => {
      setState((prev) => {
        if (prev !== 'offline') return prev;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setState('online'), reconnectedMs);
        return 'reconnected';
      });
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
      window.clearTimeout(timer.current);
    };
  }, [reconnectedMs]);

  return state;
}
