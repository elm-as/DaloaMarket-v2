import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { MoreVertical } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { REPORT_REASONS, reportUser } from '../../lib/userBlocks';

interface PersonMenuProps {
  userId?: string;
  personId: string;
  personName: string;
  isBlocked: boolean;
  setBlocked: (next: boolean) => Promise<void>;
  className?: string;
}

const row =
  'flex min-h-[52px] w-full items-center rounded-xl px-3 text-left text-[15px] text-gray-900 transition-colors hover:bg-gray-50 disabled:opacity-50';

/** Bouton « … » d'une personne : la signaler ou la bloquer. */
export const PersonMenu: React.FC<PersonMenuProps> = ({ userId, personId, personName, isBlocked, setBlocked, className }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState<'closed' | 'menu' | 'report' | 'block'>('closed');
  const [busy, setBusy] = useState(false);
  const close = () => setStep('closed');

  const open = () => {
    if (!userId) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    setStep('menu');
  };

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      close();
    } catch {
      toast.error('Ça n’a pas marché. Vérifiez votre connexion et réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const title = step === 'report' ? `Signaler ${personName}` : step === 'block' ? `Bloquer ${personName} ?` : personName;

  return (
    <>
      <button
        type="button"
        onClick={open}
        className={className || 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-900'}
        aria-label={`Signaler ou bloquer ${personName}`}
      >
        <MoreVertical className="h-5 w-5" />
      </button>

      <Modal isOpen={step !== 'closed'} onClose={close} title={title} size="sm">
        {step === 'menu' && (
          <div>
            <button type="button" className={row} onClick={() => setStep('report')}>
              Signaler à l’équipe DaloaMarket
            </button>
            {isBlocked ? (
              <button
                type="button"
                className={row}
                disabled={busy}
                onClick={() => run(() => setBlocked(false), 'Personne débloquée.')}
              >
                Débloquer
              </button>
            ) : (
              <button type="button" className={`${row} text-red-700`} onClick={() => setStep('block')}>
                Bloquer
              </button>
            )}
          </div>
        )}

        {step === 'report' && (
          <div>
            <p className="px-3 pb-2 text-sm text-gray-600">Que se passe-t-il ? La personne ne saura pas que c’est vous.</p>
            {REPORT_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                className={row}
                disabled={busy}
                onClick={() => run(() => reportUser(userId!, personId, reason), 'Signalement envoyé. Merci.')}
              >
                {reason}
              </button>
            ))}
          </div>
        )}

        {step === 'block' && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              Vous ne pourrez plus vous écrire sur DaloaMarket. Vos commandes en cours continuent. Vous pourrez débloquer
              cette personne quand vous voulez.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => setBlocked(true), 'Personne bloquée.')}
              className="h-[54px] w-full rounded-2xl bg-red-600 text-[15px] font-bold text-white disabled:opacity-50"
            >
              Bloquer
            </button>
            <button type="button" onClick={close} className="h-11 w-full text-[15px] font-semibold text-gray-700">
              Annuler
            </button>
          </div>
        )}
      </Modal>
    </>
  );
};
