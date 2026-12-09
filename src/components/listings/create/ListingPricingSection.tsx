import React, { useState } from 'react';
import { ChevronDown, Percent } from 'lucide-react';
import type { UseFormRegister, FieldErrors, UseFormSetValue } from 'react-hook-form';
import type { ListingFormValues } from '../../../pages/ListingCreatePage';
import { formatPrice, cn } from '../../../lib/utils';
import { PRO_SELLER_FEE_RATE } from '../../../lib/pricing';
import { ListingVariantsSection } from './ListingVariantsSection';
import type { ListingVariant } from '../../../types/listing';

interface ListingPricingSectionProps {
  register: UseFormRegister<ListingFormValues>;
  errors: FieldErrors<ListingFormValues>;
  setValue?: UseFormSetValue<ListingFormValues>;
  category?: string;
  priceNum: number;
  discountPercent: number;
  sellerFee: number;
  netPayout: number;
  sellerFeeRate?: number;
  isPro?: boolean;
  variants: ListingVariant[];
  onVariantsChange: (variants: ListingVariant[]) => void;
  /** Valeur actuelle du prix barré, pour ouvrir le champ s'il est déjà rempli. */
  hasOriginalPrice?: boolean;
}

const pct = (rate: number) => `${(rate * 100).toFixed(1).replace('.0', '').replace('.', ',')} %`;

/** Prix (maquette Publier 2) : un champ, une ligne de gain. Prix barré et variantes repliés. */
export const ListingPricingSection: React.FC<ListingPricingSectionProps> = ({
  register,
  errors,
  category,
  priceNum,
  discountPercent,
  netPayout,
  sellerFeeRate = 0,
  isPro = false,
  variants,
  onVariantsChange,
  hasOriginalPrice = false,
}) => {
  const [showPromo, setShowPromo] = useState(hasOriginalPrice);
  const [showVariants, setShowVariants] = useState(variants.length > 0);
  const hasPrice = !Number.isNaN(priceNum) && priceNum >= 300;

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1.5 block text-sm font-semibold text-gray-900">Prix</label>
        <div className="relative">
          <input
            type="number"
            inputMode="numeric"
            {...register('price', { required: 'Le prix est requis', min: { value: 300, message: 'Minimum 300 F' } })}
            placeholder="0"
            className="h-14 w-full rounded-2xl border border-gray-200 bg-white pl-4 pr-16 text-2xl font-extrabold tabular-nums text-gray-900 placeholder:text-gray-300 focus:border-[#FF9800] focus:outline-none focus:ring-4 focus:ring-[#FF9800]/15"
          />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-500">F CFA</span>
        </div>
        {errors.price && <p className="ml-1 mt-1 text-xs font-semibold text-red-500">{errors.price.message}</p>}
        {hasPrice && (
          <p className="mt-2 text-[13px] text-gray-600">
            Vous recevez <span className="font-bold tabular-nums text-emerald-700">{formatPrice(netPayout)}</span>
            {sellerFeeRate > 0 ? ` (commission ${pct(sellerFeeRate)} seulement si ça se vend)` : ' (sans commission)'}
            {!isPro && sellerFeeRate > PRO_SELLER_FEE_RATE && priceNum >= 2000 && (
              <> · Pro : {formatPrice(priceNum - Math.round(priceNum * PRO_SELLER_FEE_RATE))}</>
            )}
          </p>
        )}
      </div>

      {showPromo ? (
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-sm font-semibold text-gray-900">
              Prix avant promo <span className="font-normal text-gray-500">(barré sur l’annonce)</span>
            </label>
            {discountPercent > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded-lg bg-red-50 px-2 py-0.5 text-xs font-bold text-red-600">
                <Percent className="h-3 w-3" />-{discountPercent} %
              </span>
            )}
          </div>
          <input
            type="number"
            inputMode="numeric"
            {...register('original_price', { min: { value: 0, message: 'Minimum 0 F' } })}
            placeholder="Ex : 15 000"
            className="h-12 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:border-[#FF9800] focus:outline-none focus:ring-4 focus:ring-[#FF9800]/15"
          />
          {errors.original_price && <p className="ml-1 mt-1 text-xs font-semibold text-red-500">{errors.original_price.message}</p>}
        </div>
      ) : (
        <button type="button" onClick={() => setShowPromo(true)} className="min-h-[44px] text-sm font-semibold text-[#E65100]">
          + Ajouter un prix barré (promo)
        </button>
      )}

      <div className="rounded-2xl border border-gray-200">
        <button
          type="button"
          onClick={() => setShowVariants((v) => !v)}
          aria-expanded={showVariants}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 text-left"
        >
          <span className="text-[15px] font-semibold text-gray-900">
            Plusieurs tailles ou couleurs
            {variants.length > 0 && <span className="ml-1.5 text-sm font-normal text-gray-500">· {variants.length}</span>}
          </span>
          <ChevronDown className={cn('h-4 w-4 text-gray-400 transition-transform', showVariants && 'rotate-180')} />
        </button>
        {showVariants && (
          <div className="border-t border-gray-100 p-2">
            <ListingVariantsSection variants={variants} category={category} onChange={onVariantsChange} />
          </div>
        )}
      </div>
    </div>
  );
};

export default ListingPricingSection;
