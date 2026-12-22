import React, { useState } from 'react';
import { ArrowUpDown, ChevronDown } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { cn } from '../../lib/utils';

export interface ExpressStop {
  district: string;
  landmark: string;
}

interface ExpressRouteCardProps {
  districts: string[];
  from: ExpressStop;
  to: ExpressStop;
  onFrom: (stop: ExpressStop) => void;
  onTo: (stop: ExpressStop) => void;
  onSwap: () => void;
  fromError?: string;
  toError?: string;
}

/** Le trajet : deux arrêts reliés, chacun avec son quartier et un repère. */
export const ExpressRouteCard: React.FC<ExpressRouteCardProps> = ({
  districts,
  from,
  to,
  onFrom,
  onTo,
  onSwap,
  fromError,
  toError,
}) => {
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const current = picking === 'from' ? from : to;

  const choose = (district: string) => {
    if (picking === 'from') onFrom({ ...from, district });
    if (picking === 'to') onTo({ ...to, district });
    setPicking(null);
  };

  const stop = (
    id: 'from' | 'to',
    title: string,
    value: ExpressStop,
    onChange: (s: ExpressStop) => void,
    placeholder: string,
    error?: string
  ) => (
    <div className="relative pl-8">
      <span
        aria-hidden="true"
        className={cn(
          'absolute left-1 top-[13px] h-3.5 w-3.5 border-[3px] bg-white',
          id === 'from' ? 'rounded-full border-[#FF9800]' : 'rounded-[4px] border-gray-900'
        )}
      />
      <button
        id={`express-${id}`}
        type="button"
        onClick={() => setPicking(id)}
        aria-haspopup="dialog"
        aria-describedby={error ? `express-${id}-error` : undefined}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left"
      >
        <span className="min-w-0">
          <span className="block text-[13px] text-gray-500">{title}</span>
          <span className={cn('block truncate text-[17px] font-bold', value.district ? 'text-gray-900' : 'text-[#E65100]')}>
            {value.district || 'Choisir le quartier'}
          </span>
        </span>
        <ChevronDown className="h-5 w-5 shrink-0 text-gray-400" />
      </button>
      {error && (
        <p id={`express-${id}-error`} role="alert" className="mt-1 text-[13px] text-red-700">
          {error}
        </p>
      )}
      <input
        type="text"
        value={value.landmark}
        onChange={(e) => onChange({ ...value, landmark: e.target.value })}
        aria-label={`${title} : un repère`}
        placeholder={placeholder}
        maxLength={120}
        className="mt-2 h-12 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-base text-gray-900 placeholder:text-gray-400 focus:border-[#FF9800] focus:outline-none"
      />
    </div>
  );

  return (
    <section aria-label="Le trajet" className="relative rounded-2xl bg-white p-4 sm:p-5">
      <span aria-hidden="true" className="absolute bottom-[104px] left-[26.5px] top-[50px] w-0.5 bg-gray-200 sm:bottom-[108px] sm:left-[30.5px] sm:top-[54px]" />
      {stop('from', 'On récupère le colis à', from, onFrom, 'Repère : face à la pharmacie', fromError)}
      <div className="flex justify-end py-2">
        <button
          type="button"
          onClick={onSwap}
          aria-label="Inverser le départ et l’arrivée"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-gray-700 active:scale-95"
        >
          <ArrowUpDown className="h-5 w-5" />
        </button>
      </div>
      {stop('to', 'On le livre à', to, onTo, 'Repère : portail bleu', toError)}

      <Modal
        isOpen={picking !== null}
        onClose={() => setPicking(null)}
        title={picking === 'from' ? 'On récupère où ?' : 'On livre où ?'}
        size="md"
      >
        <div className="flex flex-wrap gap-2 pb-2">
          {districts.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => choose(d)}
              aria-pressed={current.district === d}
              className={cn(
                'h-11 rounded-full border px-4 text-[15px]',
                current.district === d
                  ? 'border-[#FF9800] bg-[#FFF4E6] font-bold text-[#E65100]'
                  : 'border-gray-200 bg-white font-medium text-gray-800'
              )}
            >
              {d}
            </button>
          ))}
        </div>
      </Modal>
    </section>
  );
};
