import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BellPlus, BellRing } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useSupabase } from '../../hooks/useSupabase';
import { haptic } from '../../lib/haptics';

interface Props {
  query: string;
  category?: string | null;
  district?: string | null;
  maxPrice?: number | null;
}

/** Fin de liste « Pas trouvé ? » : alerte sur les nouvelles annonces (même table que l'app, search_alerts). */
export const SearchAlertCard: React.FC<Props> = ({ query, category, district, maxPrice }) => {
  const { user } = useSupabase();
  const navigate = useNavigate();
  const location = useLocation();
  const q = query.trim();
  const [alertId, setAlertId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setAlertId(null);
    if (!user || q.length < 2) return;
    let active = true;
    (supabase as any)
      .from('search_alerts')
      .select('id, query')
      .eq('user_id', user.id)
      .then(({ data }: { data: { id: string; query: string }[] | null }) => {
        if (!active) return;
        const hit = (data || []).find((a) => a.query.trim().toLowerCase() === q.toLowerCase());
        setAlertId(hit?.id ?? null);
      });
    return () => {
      active = false;
    };
  }, [user, q]);

  if (q.length < 2) return null;

  const onPress = async () => {
    if (!user) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
      return;
    }
    setBusy(true);
    if (alertId) {
      const { error } = await (supabase as any).from('search_alerts').delete().eq('id', alertId);
      setBusy(false);
      if (error) return toast.error('Réessayez dans un instant.');
      setAlertId(null);
      toast.success('Alerte retirée');
      return;
    }
    const { data, error } = await (supabase as any)
      .from('search_alerts')
      .insert({
        user_id: user.id,
        query: q.slice(0, 80),
        category: category || null,
        district: district || null,
        max_price: maxPrice && maxPrice > 0 ? Math.round(maxPrice) : null,
      })
      .select('id')
      .single();
    setBusy(false);
    if (error) {
      toast.error(String(error.message || '').includes('10 alertes') ? error.message : 'Alerte non créée. Réessayez dans un instant.');
      return;
    }
    haptic('success');
    setAlertId(data?.id ?? null);
    toast.success('Alerte créée');
  };

  return (
    <div className="mx-auto my-6 flex max-w-md flex-col items-center gap-1 rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] p-4 text-center">
      {alertId ? <BellRing className="h-6 w-6 text-emerald-700" /> : <BellPlus className="h-6 w-6 text-[#E65100]" />}
      <p className="font-bold text-gray-900">{alertId ? `Alerte active pour « ${q} »` : 'Pas trouvé ce qu’il vous faut ?'}</p>
      <p className="text-[13px] text-gray-500">
        {alertId
          ? 'Vous serez prévenu dès qu’une nouvelle annonce arrive.'
          : `On vous prévient dès qu’une nouvelle annonce « ${q} » arrive.`}
      </p>
      <button
        type="button"
        onClick={onPress}
        disabled={busy}
        className={
          alertId
            ? 'mt-2 min-h-[48px] w-full rounded-2xl border border-gray-200 bg-white text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-60'
            : 'mt-2 min-h-[48px] w-full rounded-2xl bg-[#FF9800] text-sm font-bold text-white hover:bg-[#F57C00] disabled:opacity-60'
        }
      >
        {busy ? '...' : alertId ? 'Retirer l’alerte' : 'Créer l’alerte'}
      </button>
    </div>
  );
};
