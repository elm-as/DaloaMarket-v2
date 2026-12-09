import React, { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import toast from 'react-hot-toast';
import { useSupabase } from '../../hooks/useSupabase';
import { supabase } from '../../lib/supabase';
import { cn } from '../../lib/utils';

interface InlineSellerRatingProps {
  userId: string;
  sellerId: string;
  listingId: string;
  /** Retrait en boutique : autres choix rapides, pas de livreur. */
  isPickup?: boolean;
  /** Livreur à noter en même temps que le vendeur. */
  driverId?: string | null;
}

/**
 * Notation du vendeur directement depuis le suivi, une fois la commande
 * reçue. Un seul avis par acheteur et par annonce (contrainte UNIQUE en base).
 */
// Mêmes choix rapides que l'app (BuyerDeliveredView) : un tap au lieu d'un texte.
const DELIVERY_CHIPS = ['Rapide', 'Poli', 'Colis intact', 'Conforme à l’annonce'];
const PICKUP_CHIPS = ['Bon accueil', 'Prêt à temps', 'Conforme à l’annonce'];

export const InlineSellerRating: React.FC<InlineSellerRatingProps> = ({ userId, sellerId, listingId, isPickup = false, driverId = null }) => {
  const { userProfile } = useSupabase();
  const [chips, setChips] = useState<string[]>([]);
  const chipList = isPickup ? PICKUP_CHIPS : DELIVERY_CHIPS;
  const [existing, setExisting] = useState<number | null | undefined>(undefined);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase
      .from('reviews')
      .select('rating')
      .eq('reviewer_id', userId)
      .eq('listing_id', listingId)
      .maybeSingle()
      .then(({ data }) => alive && setExisting(data?.rating ?? null));
    return () => {
      alive = false;
    };
  }, [userId, listingId]);

  if (existing === undefined) return null;

  if (existing !== null) {
    return (
      <p className="flex items-center gap-1.5 text-[13px] text-emerald-800">
        Merci, vous avez noté ce vendeur
        <span className="inline-flex items-center gap-0.5 font-semibold">
          {existing}
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
        </span>
      </p>
    );
  }

  const submit = async () => {
    if (rating === 0) return;
    setSaving(true);
    const text = [chips.join(' · '), comment.trim()].filter(Boolean).join(' · ');
    const { error } = await supabase.from('reviews').insert({
      reviewer_id: userId,
      reviewed_id: sellerId,
      listing_id: listingId,
      rating,
      comment: text,
    });
    if (error && error.code !== '23505') {
      setSaving(false);
      toast.error('Note non envoyée. Réessayez dans un instant.');
      return;
    }
    // Comme dans l'app, la note compte aussi pour le livreur (sa moyenne est recalculée en base).
    if (!error && driverId) {
      await supabase
        .from('delivery_person_reviews')
        .insert({
          delivery_person_id: driverId,
          reviewer_id: userId,
          reviewer_name: userProfile?.full_name || 'Client',
          rating,
          comment: text || null,
        })
        .then(() => undefined, () => undefined);
    }
    setSaving(false);
    toast.success('Merci pour votre note');
    setExisting(rating);
  };

  const shown = hover || rating;
  return (
    <div className="space-y-2">
      <p className="text-[15px] font-bold text-gray-900">{isPickup ? 'Comment s’est passé le retrait ?' : 'Comment s’est passée la livraison ?'}</p>
      <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            onMouseEnter={() => setHover(n)}
            aria-label={`${n} étoile${n > 1 ? 's' : ''}`}
            className="p-0.5"
          >
            <Star className={cn('h-7 w-7 transition-colors', n <= shown ? 'fill-amber-400 text-amber-400' : 'text-gray-300')} />
          </button>
        ))}
      </div>
      {rating > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            {chipList.map((c) => {
              const on = chips.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setChips((prev) => (on ? prev.filter((x) => x !== c) : [...prev, c]))}
                  className={cn(
                    'h-9 rounded-full border px-3.5 text-[13px] font-semibold',
                    on ? 'border-[#FFE0B2] bg-[#FFF4E6] text-[#BF360C]' : 'border-gray-200 bg-white text-gray-700'
                  )}
                >
                  {c}
                </button>
              );
            })}
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value.slice(0, 500))}
            rows={2}
            placeholder="Un mot pour les autres acheteurs (facultatif)"
            className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-[var(--color-primary)]"
          />
          <button
            type="button"
            onClick={submit}
            disabled={saving}
            className="h-11 w-full rounded-xl bg-[#FF9800] px-4 text-[15px] font-bold text-white hover:bg-[#FB8C00] disabled:opacity-60"
          >
            {saving ? 'Envoi…' : 'Envoyer ma note'}
          </button>
        </>
      )}
    </div>
  );
};
