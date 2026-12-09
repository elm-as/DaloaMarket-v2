import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Lightbulb, Wallet } from 'lucide-react';
import { useSupabase } from '../hooks/useSupabase';
import { supabase } from '../lib/supabase';
import { usePageTitle } from '../hooks/usePageTitle';
import { Skeleton } from '../components/ui/Skeleton';
import { haptic } from '../lib/haptics';
import { usePhase } from '../contexts/PhaseContext';

interface WeeklyStats {
  days: { day: string; visitors: number }[];
  visitors: number;
  favorites: number;
  messages: number;
  sales: number;
  active_listings: number;
  focus: { listing_id: string; title: string; price: number; visitors: number; favorites: number } | null;
}

const DAY_LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const CHART_HEIGHT = 120;

/** Un seul conseil concret par semaine, tiré des chiffres du vendeur (même texte que l'app). */
function weeklyTip(s: WeeklyStats, userId: string) {
  if (s.focus) {
    return {
      text: `« ${s.focus.title} » est vu ${s.focus.visitors} fois mais jamais acheté. Ajoutez une photo portée ou baissez un peu le prix.`,
      cta: 'Modifier l’annonce',
      href: `/create-listing?id=${s.focus.listing_id}`,
    };
  }
  if (s.active_listings === 0) {
    return {
      text: 'Vous n’avez aucune annonce en ligne. Publiez un article pour être vu cette semaine.',
      cta: 'Publier un article',
      href: '/create-listing',
    };
  }
  if (s.favorites > 0 && s.sales === 0) {
    return {
      text: `${s.favorites} personne${s.favorites > 1 ? 's ont' : ' a'} gardé vos articles en favori sans acheter. Une petite baisse de prix peut les décider.`,
      cta: 'Voir ma boutique',
      href: `/seller/${userId}`,
    };
  }
  return {
    text: 'Partagez une annonce en Statut WhatsApp le matin : c’est là que les clients de Daloa regardent.',
    cta: 'Voir ma boutique',
    href: `/seller/${userId}`,
  };
}

const MyStatsPage: React.FC = () => {
  usePageTitle('Statistiques');
  const navigate = useNavigate();
  const { user } = useSupabase();
  const { showMonetisation } = usePhase();
  const [stats, setStats] = useState<WeeklyStats | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setFailed(false);
    const { data, error } = await (supabase as any).rpc('seller_weekly_stats');
    if (error || !data) {
      setFailed(true);
      return;
    }
    setStats(data as WeeklyStats);
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const chart = useMemo(() => {
    const days = stats?.days ?? [];
    const max = Math.max(1, ...days.map((d) => d.visitors));
    const best = days.reduce((b, d, i) => (d.visitors > (days[b]?.visitors ?? -1) ? i : b), 0);
    return { days, max, best };
  }, [stats]);

  const funnel = stats
    ? [
        { label: 'Visiteurs', v: stats.visitors },
        { label: 'Favoris', v: stats.favorites },
        { label: 'Messages', v: stats.messages },
        { label: 'Commandes', v: stats.sales },
      ]
    : [];
  const funnelMax = Math.max(1, ...funnel.map((f) => f.v));
  const tip = stats && user ? weeklyTip(stats, user.id) : null;
  const shown = picked != null ? chart.days[picked] : null;

  return (
    <div className="mx-auto min-h-screen w-full max-w-2xl bg-[#F8F9FA] pb-20">
      <div className="flex items-center gap-2 px-3 pb-3 pt-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Retour"
          className="flex h-11 w-11 items-center justify-center rounded-full text-gray-900 hover:bg-gray-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-2xl font-bold text-gray-900">Statistiques</h1>
      </div>

      <div className="space-y-3 px-4">
        {failed ? (
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <p className="font-bold text-gray-900">Les chiffres ne se chargent pas</p>
            <p className="mt-1 text-[13px] text-gray-500">Vérifiez votre connexion puis réessayez.</p>
            <button
              type="button"
              onClick={load}
              className="mt-3 min-h-[44px] rounded-2xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-900 hover:bg-gray-50"
            >
              Réessayer
            </button>
          </div>
        ) : !stats ? (
          <>
            <Skeleton height="210px" className="rounded-2xl" />
            <Skeleton height="170px" className="rounded-2xl" />
          </>
        ) : (
          <>
            {/* Cette semaine */}
            <section className="rounded-2xl border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">Cette semaine</p>
              <div className="mt-1 flex items-baseline justify-between">
                <p className="text-[15px] font-semibold text-gray-700">
                  {shown
                    ? `Visiteurs le ${new Date(shown.day + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long' })}`
                    : 'Visiteurs de la boutique'}
                </p>
                <p className="text-[28px] font-extrabold tabular-nums text-gray-900">
                  {(shown ? shown.visitors : stats.visitors).toLocaleString('fr-FR')}
                </p>
              </div>
              <div className="mt-3 flex items-end gap-0.5" role="img" aria-label={`Visiteurs par jour : ${chart.days.map((d) => d.visitors).join(', ')}`}>
                {chart.days.map((d, i) => {
                  const h = d.visitors > 0 ? Math.max(4, Math.round((d.visitors / chart.max) * CHART_HEIGHT)) : 2;
                  const on = picked === i || (picked == null && i === chart.best && d.visitors > 0);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      title={`${d.visitors} visiteur${d.visitors > 1 ? 's' : ''}`}
                      onClick={() => {
                        haptic('light');
                        setPicked(picked === i ? null : i);
                      }}
                      className="flex min-h-[44px] flex-1 flex-col items-center gap-1.5"
                    >
                      <span className="flex w-full items-end justify-center" style={{ height: CHART_HEIGHT }}>
                        <span
                          className="w-[70%] rounded-t"
                          style={{ height: h, backgroundColor: on ? '#FF9800' : '#FFE0B2' }}
                        />
                      </span>
                      <span className={`text-xs ${on ? 'font-bold text-gray-900' : 'text-gray-500'}`}>
                        {DAY_LETTERS[new Date(d.day + 'T12:00:00').getDay()]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Du regard à l'achat */}
            <section className="rounded-2xl border border-gray-200 bg-white p-4">
              <p className="font-bold text-gray-900">Du regard à l’achat</p>
              <div className="mt-3 space-y-3">
                {funnel.map((f) => (
                  <div key={f.label} className="space-y-1.5">
                    <div className="flex justify-between text-[15px]">
                      <span className="text-gray-700">{f.label}</span>
                      <span className="font-bold tabular-nums text-gray-900">{f.v.toLocaleString('fr-FR')}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded bg-gray-100">
                      <div
                        className="h-2 rounded bg-[#FF9800]"
                        style={{ width: `${Math.max(f.v > 0 ? 3 : 0, Math.round((f.v / funnelMax) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* À faire cette semaine */}
            {tip && (
              <section className="space-y-2 rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] p-4">
                <p className="flex items-center gap-2 font-bold text-gray-900">
                  <Lightbulb className="h-[18px] w-[18px] text-[#E65100]" /> À faire cette semaine
                </p>
                <p className="text-[15px] text-gray-700">{tip.text}</p>
                <button
                  type="button"
                  onClick={() => navigate(tip.href)}
                  className="min-h-[48px] w-full rounded-2xl border border-gray-200 bg-white text-sm font-semibold text-gray-900 hover:bg-gray-50"
                >
                  {tip.cta}
                </button>
              </section>
            )}

            {showMonetisation && (
              <button
                type="button"
                onClick={() => navigate('/mes-revenus')}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 text-left hover:bg-gray-50"
              >
                <Wallet className="h-5 w-5 text-emerald-700" />
                <span className="flex-1 text-[15px] font-semibold text-gray-900">Mes revenus</span>
                <ChevronRight className="h-4 w-4 text-gray-400" />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default MyStatsPage;
