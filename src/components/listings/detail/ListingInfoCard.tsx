import React, { useState } from 'react';
import { MapPin, Zap, ChevronDown, ChevronUp } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { formatPrice } from '../../../lib/utils';
import { ConditionBadge } from '../ConditionBadge';
import DiscountBadge from '../DiscountBadge';
import { getListingStartingPrice } from '../../../types/listing';
import type { ListingFull, ListingVariant } from '../../../types/listing';
import ListingVariantSelector from '../ListingVariantSelector';
import ListingPsychologicalSignals from './ListingPsychologicalSignals';

interface ListingInfoCardProps {
  listing: ListingFull;
  selectedVariant?: ListingVariant;
  highlightVariantRequired?: boolean;
  onVariantChange?: (variant: ListingVariant) => void;
  sellerSlot?: React.ReactNode;
}

const ListingInfoCard: React.FC<ListingInfoCardProps> = ({
  listing,
  selectedVariant,
  highlightVariantRequired = false,
  onVariantChange,
  sellerSlot,
}) => {
  const [descExpanded, setDescExpanded] = useState(false);

  const timeAgo = formatDistanceToNow(new Date(listing.created_at), { addSuffix: true, locale: fr });
  const isBoosted = listing.boosted_until && new Date(listing.boosted_until) > new Date();
  const effectivePrice = selectedVariant?.price ?? getListingStartingPrice(listing.price, listing.variants || []);
  const hasDiscount = listing.original_price != null && listing.original_price > effectivePrice;

  const priceBlock = (
    <div className="flex flex-wrap items-baseline gap-2">
      <span className="text-[28px] font-extrabold leading-tight tracking-tight text-gray-900 tabular-nums lg:text-[30px]">
        {listing.variants && listing.variants.length > 0 && !selectedVariant ? (
          <span className="mr-1.5 text-sm font-semibold text-gray-500">À partir de</span>
        ) : null}
        {formatPrice(effectivePrice)}
      </span>
      {hasDiscount && listing.original_price && (
        <>
          <span className="text-sm font-semibold text-gray-400 line-through">{formatPrice(listing.original_price)}</span>
          <DiscountBadge originalPrice={listing.original_price} currentPrice={effectivePrice} size="md" />
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-4 rounded-3xl bg-white p-5 lg:rounded-none lg:bg-transparent lg:p-0">
      {/* Téléphone : le prix d'abord. Ordinateur : le titre d'abord (maquettes Produit et Web). */}
      <div className="space-y-1.5">
        <div className="lg:hidden">{priceBlock}</div>
        <h1 className="text-xl font-extrabold leading-snug text-gray-900 lg:text-[26px]">{listing.title}</h1>
        <div className="hidden lg:block">{priceBlock}</div>
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-gray-500">
          <ConditionBadge condition={listing.condition} />
          {listing.district && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#E65100]" />
              {listing.district}
            </span>
          )}
          <span>· publié {timeAgo}</span>
          {isBoosted && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#B45309]">
              <Zap className="h-3.5 w-3.5" />
              Sponsorisé
            </span>
          )}
        </p>
      </div>

      {/* Le vendeur, juste sous l'article : à qui j'achète ? (comme l'application) */}
      {sellerSlot}

      {/* Variants */}
      {listing.variants && listing.variants.length > 0 && onVariantChange && (
        <ListingVariantSelector
          id="variant-selector"
          variants={listing.variants}
          selectedVariantId={selectedVariant?.id}
          highlightRequired={highlightVariantRequired}
          onChange={onVariantChange}
        />
      )}

      {/* Signaux FOMO, Confiance (Satisfait ou Remboursé) & Livraison Express */}
      <ListingPsychologicalSignals
        listingId={listing.id}
        stock={selectedVariant?.stock ?? listing.stock ?? 1}
        currentPrice={effectivePrice}
        originalPrice={listing.original_price}
      />

      {/* Description */}
      {listing.description && (
        <div>
          <p className="mb-1 text-sm font-bold text-gray-900">Description</p>
          <p className="text-[15px] leading-relaxed text-gray-700 whitespace-pre-wrap">
            {descExpanded || listing.description.length <= 220
              ? listing.description
              : `${listing.description.slice(0, 220)}...`}
          </p>
          {listing.description.length > 220 && (
            <button
              type="button"
              onClick={() => setDescExpanded(!descExpanded)}
              className="mt-1 inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-[#E65100] hover:underline"
            >
              <span>{descExpanded ? 'Voir moins' : 'Lire la suite'}</span>
              {descExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default ListingInfoCard;
