import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import { useSupabase } from './useSupabase';

export type NotificationPrefKey = 'order_updates' | 'price_drops' | 'weekly_deals';
export type NotificationPrefs = Record<NotificationPrefKey, boolean>;

// Sans ligne en base, tout est activé (même règle que le serveur).
// Table récente, absente des types générés.
const prefsTable = () => (supabase as any).from('notification_preferences');

const DEFAULTS: NotificationPrefs = { order_updates: true, price_drops: true, weekly_deals: true };

/** Réglages « Être prévenu » (table notification_preferences). */
export function useNotificationPrefs() {
  const { user } = useSupabase();
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    prefsTable()
      .select('order_updates, price_drops, weekly_deals')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }: { data: Partial<NotificationPrefs> | null }) => {
        if (!alive) return;
        if (data) setPrefs({ ...DEFAULTS, ...(data as Partial<NotificationPrefs>) });
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [user]);

  const toggle = useCallback(
    async (key: NotificationPrefKey) => {
      if (!user) return;
      const next = { ...prefs, [key]: !prefs[key] };
      setPrefs(next);
      const { error } = await prefsTable()
        .upsert({ user_id: user.id, ...next }, { onConflict: 'user_id' });
      if (error) {
        setPrefs(prefs);
        toast.error('Réglage non enregistré. Réessayez.');
      }
    },
    [user, prefs]
  );

  return { prefs, loaded, toggle };
}
