import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift } from 'lucide-react';
import { useSEO } from '../hooks/useSEO';
import { festivePhase } from '../lib/season';
import { fetchDailyGifts, readOpenedGifts, saveOpenedGifts, timeToNextGifts, type DailyGift } from '../lib/gifts';
import { GiftBox } from '../components/fetes/GiftBox';
import { GiftBoxLoading } from '../components/fetes/GiftBoxLoading';

/**
 * Page « Fêtes » : chaque matin, 12 articles de Daloa emballés en cadeaux.
 * On les déballe un par un, puis on les offre à quelqu'un sur WhatsApp.
 * Hors saison (après le 10 janvier), la page dit quand les cadeaux reviennent.
 */
export default function FetesPage() {
  useSEO('Les cadeaux du jour à Daloa', {
    description: 'Chaque matin, 12 articles de Daloa emballés en cadeaux. Déballez-les et offrez-les à la personne qui le mérite.',
    canonical: 'https://daloamarket.com/fetes',
  });
  const phase = festivePhase();
  const [gifts, setGifts] = useState<DailyGift[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState<string[]>(() => readOpenedGifts());

  useEffect(() => {
    if (!phase) return;
    fetchDailyGifts(12)
      .then(setGifts)
      .catch(() => setFailed(true));
  }, [phase]);

  const open = (id: string) =>
    setOpened((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      saveOpenedGifts(next);
      return next;
    });

  const openAll = () => {
    if (!gifts) return;
    const next = gifts.map((g) => g.id);
    saveOpenedGifts(next);
    setOpened(next);
  };

  if (!phase) {
    return (
      <div className="min-h-[70vh] bg-[#F8F9FA] px-4 py-16 text-center">
        <Gift className="mx-auto h-10 w-10 text-[#E65100]" />
        <h1 className="mt-3 text-2xl font-extrabold text-gray-900">Les cadeaux reviennent le 1er décembre</h1>
        <p className="mt-1 text-[15px] text-gray-600">Chaque matin des fêtes, de nouveaux paquets à ouvrir.</p>
        <Link to="/" className="mt-5 inline-flex h-12 items-center rounded-2xl bg-[#FF9800] px-6 font-bold text-white">
          Voir les annonces
        </Link>
      </div>
    );
  }

  const left = gifts ? gifts.filter((g) => !opened.includes(g.id)).length : 0;

  return (
    <div className="min-h-screen px-4 pb-28 pt-4 lg:pb-12 lg:pt-8">
      <div className="mx-auto max-w-5xl">
        <div className="text-center">
          <p className="text-xs font-bold tracking-wide text-[#E65100]">{phase === 'noel' ? 'NOËL À DALOA' : 'NOUVEL AN À DALOA'}</p>
          <h1 className="mt-1 text-[26px] font-extrabold leading-tight text-gray-900 lg:text-[34px]">Les cadeaux du jour 🎁</h1>
          <p className="mx-auto mt-1 max-w-md text-[15px] text-gray-700">
            Offrez ça à la personne qui le mérite. Ouvrez les paquets pour découvrir l’article et son prix.
          </p>
          <p className="mt-2 text-[13px] text-gray-500">Nouveaux paquets dans {timeToNextGifts()}</p>
        </div>

        {failed && (
          <p className="mt-8 text-center text-[15px] text-gray-600">Les paquets n’ont pas pu être chargés. Rechargez la page.</p>
        )}

        {!gifts && !failed && (
          <div role="status">
            <p className="mt-6 text-center text-[15px] font-semibold text-gray-900">On prépare les paquets…</p>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-8">
              {Array.from({ length: 8 }).map((_, i) => (
                <GiftBoxLoading key={i} index={i} />
              ))}
            </div>
          </div>
        )}

        {gifts && gifts.length === 0 && (
          <p className="mt-8 text-center text-[15px] text-gray-600">Pas de paquets aujourd’hui. Revenez demain matin.</p>
        )}

        {gifts && gifts.length > 0 && (
          <>
            <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-8">
              {gifts.map((g, i) => (
                <GiftBox key={g.id} gift={g} index={i} opened={opened.includes(g.id)} onOpen={open} />
              ))}
            </div>
            <div className="mt-6 text-center">
              {left > 0 ? (
                <button type="button" onClick={openAll} className="h-11 rounded-xl px-4 text-sm font-semibold text-[#E65100] hover:bg-[#FFF4E6]">
                  Tout déballer ({left})
                </button>
              ) : (
                <p className="text-[14px] text-gray-600">Tout est ouvert. Nouveaux paquets dans {timeToNextGifts()}.</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
