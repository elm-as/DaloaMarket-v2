import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { DISTRICTS } from '../../lib/utils';
import { readStoredDistrict, saveDistrict } from '../../lib/district';
import { haptic } from '../../lib/haptics';

const SEEN_KEY = 'dm_bienvenue_seen_v1';
const SHOWN = ['Lobia', 'Tazibouo', 'Commerce', 'Orly', 'Kennedy', 'Gbeulville', 'Évêché', 'Abattoir'];
const OTHERS = DISTRICTS.filter((d) => !SHOWN.includes(d));

/**
 * Bienvenue (maquette) : affiché une seule fois aux visiteurs sans compte,
 * puis rouvert depuis « Livré à » pour changer de quartier.
 */
export const DistrictSheet: React.FC<{ open?: boolean; onClose?: () => void; firstVisit?: boolean }> = ({
  open,
  onClose,
  firstVisit = false,
}) => {
  const navigate = useNavigate();
  const [auto, setAuto] = useState(false);
  const picked = readStoredDistrict();
  const [other, setOther] = useState(false);

  useEffect(() => {
    if (!firstVisit) return;
    try {
      if (!localStorage.getItem(SEEN_KEY)) setAuto(true);
    } catch {
      // ignore
    }
  }, [firstVisit]);

  const visible = open || auto;
  if (!visible) return null;

  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // ignore
    }
    setAuto(false);
    onClose?.();
  };
  // Un seul appui suffit : le quartier est enregistré et la fenêtre se ferme.
  const choose = (d: string) => {
    saveDistrict(d);
    haptic('light');
    setOther(false);
    close();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/30 sm:items-center" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="district-title"
        className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-200 sm:hidden" />
        <div className="flex items-start justify-between gap-3">
          {auto ? (
            <div>
              <h2 id="district-title" className="text-2xl font-extrabold leading-tight text-gray-900">
                Achetez et vendez à Daloa, livré chez vous
              </h2>
              <p className="mt-1 text-sm text-gray-600">Payez par Mobile Money : votre argent est gardé jusqu’à la livraison. Ou en espèces. Pas de compte à créer pour regarder.</p>
            </div>
          ) : (
            <h2 id="district-title" className="text-xl font-extrabold text-gray-900">Votre quartier</h2>
          )}
          <button
            type="button"
            onClick={close}
            aria-label={auto ? 'Passer' : 'Fermer'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
          >
            {auto ? <span className="text-sm font-semibold">Passer</span> : <X className="h-5 w-5" />}
          </button>
        </div>

        <p className="mt-4 text-[15px] font-bold text-gray-900">Vous êtes dans quel quartier ?</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {SHOWN.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => choose(d)}
              className={`h-11 rounded-xl border text-sm ${picked === d ? 'border-[#FF9800] bg-[#FFF4E6] font-bold text-[#BF360C]' : 'border-gray-200 font-medium text-gray-700'}`}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOther(true)}
            className={`h-11 rounded-xl border text-sm ${other || (picked && !SHOWN.includes(picked)) ? 'border-[#FF9800] bg-[#FFF4E6] font-bold text-[#BF360C]' : 'border-gray-200 font-medium text-gray-700'}`}
          >
            Autre
          </button>
        </div>
        {other && (
          <select
            value={picked && !SHOWN.includes(picked) ? picked : ''}
            onChange={(e) => choose(e.target.value)}
            className="mt-2 h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm"
            aria-label="Choisir un autre quartier"
          >
            <option value="" disabled>Choisir…</option>
            {OTHERS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        )}
        <p className="mt-2 text-xs text-gray-500">Touchez votre quartier pour voir les annonces. Vous pourrez le changer dans « Livré à ».</p>

        {auto && (
          <button
            type="button"
            onClick={() => {
              close();
              navigate('/login', { state: { from: '/' } });
            }}
            className="mt-1 h-11 w-full text-sm font-semibold text-[#E65100]"
          >
            J’ai déjà un compte
          </button>
        )}
      </div>
    </div>
  );
};
