import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

// La table n'est pas encore dans les types générés.
const blocks = () => (supabase as any).from('user_blocks');

/** Motifs proposés, identiques dans l'application. */
export const REPORT_REASONS = ['Arnaque ou fraude', 'Insultes ou menaces', 'Contenu inapproprié', 'Faux compte'];

export async function reportUser(reporterId: string, reportedUserId: string, reason: string): Promise<void> {
  const { error } = await supabase
    .from('reports')
    .insert({ reporter_id: reporterId, reported_user_id: reportedUserId, listing_id: null, reason });
  if (error) throw error;
}

/** Vrai si l'envoi a été refusé parce que l'une des deux personnes a bloqué l'autre. */
export const isClosedConversation = (err: unknown) =>
  String((err as { message?: string })?.message || '').includes('conversation_fermee');

/** Blocage d'une personne par l'utilisateur connecté. */
export function useUserBlock(userId?: string, otherId?: string) {
  const [isBlocked, setIsBlocked] = useState(false);

  useEffect(() => {
    let active = true;
    setIsBlocked(false);
    if (!userId || !otherId || userId === otherId) return;
    blocks()
      .select('blocked_id')
      .eq('blocker_id', userId)
      .eq('blocked_id', otherId)
      .maybeSingle()
      .then(({ data }: { data: unknown }) => {
        if (active) setIsBlocked(Boolean(data));
      });
    return () => {
      active = false;
    };
  }, [userId, otherId]);

  const setBlocked = useCallback(
    async (next: boolean) => {
      if (!userId || !otherId) return;
      const { error } = next
        ? await blocks().upsert(
            { blocker_id: userId, blocked_id: otherId },
            { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true }
          )
        : await blocks().delete().eq('blocker_id', userId).eq('blocked_id', otherId);
      if (error) throw error;
      setIsBlocked(next);
    },
    [userId, otherId]
  );

  return { isBlocked, setBlocked };
}
