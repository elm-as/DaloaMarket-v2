import React from 'react';
import type { GiftRecipient } from '../../lib/gifts';

/** Mode « Offrir » : à qui livrer le cadeau, et un mot facultatif. */
export const GiftRecipientCard: React.FC<{
  value: GiftRecipient;
  onChange: (next: GiftRecipient) => void;
  error?: string | null;
}> = ({ value, onChange, error }) => {
  const field =
    'h-12 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-[15px] text-gray-900 outline-none focus:border-[#FF9800]';
  return (
    <div className="space-y-3 rounded-[18px] border border-gray-200 bg-white p-4">
      <div>
        <p className="text-[17px] font-bold text-gray-900">Pour qui est le cadeau ?</p>
        <p className="text-[13px] text-gray-600">Le livreur appelle cette personne. Elle ne voit jamais le prix.</p>
      </div>
      <label className="block">
        <span className="mb-1 block text-[13px] font-semibold text-gray-700">Son prénom</span>
        <input
          className={field}
          value={value.recipient_name}
          onChange={(e) => onChange({ ...value, recipient_name: e.target.value.slice(0, 60) })}
          placeholder="Ex : Awa"
          autoComplete="off"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-[13px] font-semibold text-gray-700">Son numéro</span>
        <input
          className={field}
          value={value.recipient_phone}
          onChange={(e) => onChange({ ...value, recipient_phone: e.target.value.slice(0, 20) })}
          placeholder="07 07 12 34 56"
          inputMode="tel"
          autoComplete="off"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-[13px] font-semibold text-gray-700">Un petit mot (facultatif)</span>
        <textarea
          className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-[15px] text-gray-900 outline-none focus:border-[#FF9800]"
          rows={2}
          value={value.message || ''}
          onChange={(e) => onChange({ ...value, message: e.target.value.slice(0, 200) })}
          placeholder="Joyeux Noël ! Tu le mérites."
        />
      </label>
      {error && <p className="text-[13px] font-semibold text-red-700">{error}</p>}
    </div>
  );
};
