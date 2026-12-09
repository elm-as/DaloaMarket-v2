import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export type UserNotificationKind =
  | 'order'
  | 'order_ok'
  | 'message'
  | 'price_drop'
  | 'shop_listing'
  | 'search_alert'
  | 'restock'
  | 'system';

export interface UserNotification {
  id: string;
  kind: UserNotificationKind;
  title: string;
  body: string | null;
  url: string | null;
  data: { order_id?: string; listing_id?: string; partner_id?: string; seller_id?: string } | null;
  read_at: string | null;
  created_at: string;
}

// Table pas encore dans database.types : même requêtes que inboxService de l'app.
const db = supabase as any;

/** Notifications de l'utilisateur, tenues à jour en temps réel (comme la cloche de l'app). */
export function useNotifications(userId?: string | null) {
  const [items, setItems] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setLoading(false);
      return;
    }
    const { data } = await db
      .from('user_notifications')
      .select('id, kind, title, body, url, data, read_at, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(60);
    setItems((data ?? []) as UserNotification[]);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    load();
    if (!userId) return;
    const channel = supabase
      .channel(`web_user_notifications_${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_notifications', filter: `user_id=eq.${userId}` }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, load]);

  /** Sans liste : tout marquer lu. */
  const markRead = useCallback(
    async (ids?: string[]) => {
      const now = new Date().toISOString();
      setItems((prev) => prev.map((n) => (!ids || ids.includes(n.id) ? { ...n, read_at: n.read_at || now } : n)));
      await db.rpc('mark_notifications_read', { p_ids: ids && ids.length ? ids : null });
    },
    []
  );

  return { items, loading, unread: items.filter((n) => !n.read_at).length, markRead, reload: load };
}
