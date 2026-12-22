import React from 'react';
import { PackageCheck, ShieldCheck, Truck } from 'lucide-react';
import { formatPrice } from '../../../lib/utils';
import { DELIVERY_MIN } from '../../../lib/delivery';
import { useDistrict } from '../../../lib/district';

interface ListingPsychologicalSignalsProps {
  listingId: string;
  stock: number;
  currentPrice: number;
  originalPrice?: number | null;
}

/**
 * Maquette Produit : stock bas ou remise, puis trois réponses aux questions
 * qu'on se pose avant d'acheter. Mêmes textes que l'app.
 */
export const ListingPsychologicalSignals: React.FC<ListingPsychologicalSignalsProps> = ({
  stock,
  currentPrice,
  originalPrice,
}) => {
  const district = useDistrict();
  const effectiveStock = Math.max(0, stock);
  const isLowStock = effectiveStock > 0 && effectiveStock <= 3;
  const savingsAmount = originalPrice != null && originalPrice > currentPrice ? originalPrice - currentPrice : 0;

  return (
    <div className="space-y-2.5">
      {(isLowStock || savingsAmount > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {isLowStock && (
            <span className="rounded-full bg-[#FFFBEB] px-2.5 py-1 text-xs font-semibold text-[#B45309]">
              Plus que {effectiveStock} en stock
            </span>
          )}
          {savingsAmount > 0 && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              {formatPrice(savingsAmount)} de moins
            </span>
          )}
        </div>
      )}

      <div className="space-y-2.5 rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
        <p className="flex items-center gap-2.5">
          <Truck className="h-[18px] w-[18px] shrink-0 text-[#E65100]" />
          <span>
            <b className="text-gray-900">Livré à {district || 'Daloa'}</b> · dès {formatPrice(DELIVERY_MIN)}
          </span>
        </p>
        <p className="flex items-center gap-2.5">
          <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-emerald-700" />
          Mobile Money : argent gardé jusqu’à la livraison. Ou espèces au livreur.
        </p>
        <p className="flex items-center gap-2.5">
          <PackageCheck className="h-[18px] w-[18px] shrink-0 text-[#0066CC]" />
          Vérifiez le colis avant de donner le code
        </p>
      </div>
    </div>
  );
};

export default ListingPsychologicalSignals;
