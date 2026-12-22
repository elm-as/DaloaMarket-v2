import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

// Table et fonction absentes des types générés.
const db = supabase as any;

/** Suivre une boutique : mêmes données que l'application (shop_follows). */
export function useShopFollow(userId?: string, sellerId?: string) {
  const [isFollowing, setIsFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);

  useEffect(() => {
    let active = true;
    setIsFollowing(false);
    setFollowers(0);
    if (!sellerId) return;
    db.rpc('shop_follower_count', { p_seller: sellerId }).then(({ data }: { data: unknown }) => {
      if (active) setFollowers(Number(data ?? 0));
    });
    if (userId && userId !== sellerId) {
      db.from('shop_follows')
        .select('seller_id')
        .eq('follower_id', userId)
        .eq('seller_id', sellerId)
        .maybeSingle()
        .then(({ data }: { data: unknown }) => {
          if (active) setIsFollowing(Boolean(data));
        });
    }
    return () => {
      active = false;
    };
  }, [userId, sellerId]);

  const setFollowing = useCallback(
    async (next: boolean) => {
      if (!userId || !sellerId) return;
      const { error } = next
        ? await db
            .from('shop_follows')
            .upsert(
              { follower_id: userId, seller_id: sellerId },
              { onConflict: 'follower_id,seller_id', ignoreDuplicates: true }
            )
        : await db.from('shop_follows').delete().eq('follower_id', userId).eq('seller_id', sellerId);
      if (error) throw error;
      setIsFollowing(next);
      setFollowers((n) => Math.max(0, n + (next ? 1 : -1)));
    },
    [userId, sellerId]
  );

  return { isFollowing, followers, setFollowing };
}
