import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { WEB_WIZARD_STEPS } from './listingCreatePayload';

interface ListingWizardHeaderProps {
  currentStep: number;
  isEditing: boolean;
  isDraftRestored: boolean;
  onBack: () => void;
  onStepSelect: (step: number) => void;
  onResetDraft: () => void;
}

export const ListingWizardHeader: React.FC<ListingWizardHeaderProps> = ({
  currentStep,
  isEditing,
  isDraftRestored,
  onBack,
  onStepSelect,
  onResetDraft,
}) => {
  const total = WEB_WIZARD_STEPS.length;
  const step = WEB_WIZARD_STEPS[currentStep - 1];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-gray-900">
              {isEditing ? 'Modifier' : 'Vendre'} · {currentStep} sur {total} : {step?.label}
            </p>
            <div className="mt-1.5 flex gap-1">
              {WEB_WIZARD_STEPS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Étape ${s.id} : ${s.label}`}
                  onClick={() => onStepSelect(s.id)}
                  className={cn('h-1.5 flex-1 rounded-full', s.id <= currentStep ? 'bg-[#FF9800]' : 'bg-gray-200')}
                />
              ))}
            </div>
          </div>
        </div>
      </header>

      <h1 className="mx-auto mt-5 max-w-2xl px-4 text-2xl font-extrabold text-gray-900">{step?.title}</h1>

      {isDraftRestored && !isEditing && (
        <div className="mx-auto mt-3 max-w-2xl px-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#FFE0B2] bg-[#FFF4E6] px-3.5 py-2 text-[13px] text-gray-800">
            <span className="font-semibold">Brouillon repris là où vous vous étiez arrêté</span>
            <button
              type="button"
              onClick={onResetDraft}
              className="min-h-[36px] shrink-0 font-semibold text-[#E65100]"
            >
              Recommencer
            </button>
          </div>
        </div>
      )}
    </>
  );
};
