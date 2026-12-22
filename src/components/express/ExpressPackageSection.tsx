import React from 'react';
import { FileText, KeyRound, Package, Utensils } from 'lucide-react';
import { cn } from '../../lib/utils';

export const EXPRESS_PACKAGE_TYPES = [
  { id: 'parcel', label: 'Colis', Icon: Package },
  { id: 'envelope', label: 'Papiers', Icon: FileText },
  { id: 'food', label: 'Repas', Icon: Utensils },
  { id: 'keys_urgent', label: 'Clés', Icon: KeyRound },
] as const;

interface ExpressPackageSectionProps {
  packageType: string;
  onPackageTypeChange: (value: string) => void;
  packageDescription: string;
  onPackageDescriptionChange: (value: string) => void;
  isSealed: boolean;
  onToggleSealed: () => void;
  isFragile: boolean;
  onToggleFragile: () => void;
}

export const ExpressPackageSection: React.FC<ExpressPackageSectionProps> = ({
  packageType,
  onPackageTypeChange,
  packageDescription,
  onPackageDescriptionChange,
  isSealed,
  onToggleSealed,
  isFragile,
  onToggleFragile,
}) => (
  <section aria-labelledby="express-what" className="rounded-2xl bg-white p-4 sm:p-5">
    <h2 id="express-what" className="text-[17px] font-bold text-gray-900">Vous envoyez quoi ?</h2>
    <div className="mt-3 grid grid-cols-4 gap-2">
      {EXPRESS_PACKAGE_TYPES.map(({ id, label, Icon }) => {
        const selected = packageType === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            onClick={() => onPackageTypeChange(id)}
            className={cn(
              'flex h-[76px] flex-col items-center justify-center gap-1.5 rounded-xl border text-[13px]',
              selected
                ? 'border-[#FF9800] bg-[#FFF4E6] font-bold text-[#E65100]'
                : 'border-gray-200 bg-white font-medium text-gray-700'
            )}
          >
            <Icon className="h-[22px] w-[22px]" />
            {label}
          </button>
        );
      })}
    </div>

    <input
      type="text"
      value={packageDescription}
      onChange={(e) => onPackageDescriptionChange(e.target.value)}
      aria-label="Précision pour le livreur"
      aria-describedby="express-privacy"
      placeholder="Précision : sac noir, enveloppe A4"
      maxLength={140}
      className="mt-3 h-12 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-base text-gray-900 placeholder:text-gray-400 focus:border-[#FF9800] focus:outline-none"
    />
    <p id="express-privacy" className="mt-1.5 text-[13px] text-gray-500">N’écrivez ni la marque ni la valeur.</p>

    <div className="mt-2 divide-y divide-gray-100">
      {[
        { label: 'Le colis est bien fermé', checked: isSealed, toggle: onToggleSealed },
        { label: 'C’est fragile', checked: isFragile, toggle: onToggleFragile },
      ].map((o) => (
        <label key={o.label} className="flex min-h-[48px] cursor-pointer items-center justify-between text-[15px] text-gray-900">
          {o.label}
          <input type="checkbox" checked={o.checked} onChange={o.toggle} className="h-5 w-5 accent-[#FF9800]" />
        </label>
      ))}
    </div>
  </section>
);
