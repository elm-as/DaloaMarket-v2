import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { LoadingSpinner } from '../../ui/LoadingSpinner';

interface ListingWizardBottomBarProps {
  currentStep: number;
  isEditing: boolean;
  submitting: boolean;
  onPrevious?: () => void;
  /** Petite phrase sous le bouton (ex. la commission à l'étape 3). */
  footnote?: string;
  onNext: () => void;
  onSubmit: () => void;
}

/**
 * Barre d'action fixe en bas de l'assistant de création/édition d'annonce.
 */
export const ListingWizardBottomBar: React.FC<ListingWizardBottomBarProps> = ({
  currentStep,
  isEditing,
  submitting,
  footnote,
  onNext,
  onSubmit,
}) => (
  <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white px-4 py-3 pb-safe">
    {footnote && <p className="mx-auto mb-2 max-w-2xl text-center text-xs text-gray-500">{footnote}</p>}
    <div className="mx-auto flex max-w-2xl items-center gap-3">

      {currentStep < 3 ? (
        <button
          type="button"
          onClick={onNext}
          className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#FF9800] px-5 text-base font-bold text-white hover:bg-[#FB8C00] transition-colors"
        >
          <span>Continuer</span>
        </button>
      ) : (
        <button
          type="button"
          disabled={submitting}
          onClick={onSubmit}
          className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#FF9800] px-5 text-base font-bold text-white hover:bg-[#FB8C00] disabled:opacity-60 transition-colors"
        >
          {submitting ? (
            <LoadingSpinner size="sm" className="text-white" />
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>{isEditing ? 'Enregistrer' : "Publier l'annonce"}</span>
            </>
          )}
        </button>
      )}
    </div>
  </div>
);
