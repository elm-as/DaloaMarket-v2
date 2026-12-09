import toast from 'react-hot-toast';
import { haptic } from './haptics';

/**
 * Message court avec un bouton « Annuler » pendant quelques secondes,
 * comme Gmail après l'envoi d'un mail. À utiliser après une action destructrice.
 */
export function undoToast(message: string, onUndo: () => void, durationMs = 5000): void {
  toast(
    (t) => (
      <span className="flex items-center gap-3">
        <span className="text-[14px]">{message}</span>
        <button
          onClick={() => {
            haptic('light');
            onUndo();
            toast.dismiss(t.id);
          }}
          className="shrink-0 rounded-lg px-2.5 py-1 text-[13px] font-semibold text-[var(--color-primary)] hover:bg-orange-50"
        >
          Annuler
        </button>
      </span>
    ),
    { duration: durationMs },
  );
}
