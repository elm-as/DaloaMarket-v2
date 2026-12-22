import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCart } from '../../contexts/CartContext';
import type { ListingFull, ListingVariant } from '../../types/listing';
import { haptic } from '../../lib/haptics';


interface AddToCartSectionProps {
  listing: ListingFull;
  selectedVariant?: ListingVariant;
  onRequireVariantSelect?: () => void;
}

export const AddToCartSection: React.FC<AddToCartSectionProps> = ({
  listing,
  selectedVariant,
  onRequireVariantSelect,
}) => {
  const navigate = useNavigate();
  const { addToCart, updateQuantity, removeFromCart, items } = useCart();
  const [adding, setAdding] = useState(false);
  const variants = listing.variants || [];
  const hasVariants = variants.length > 0;
  const hasAvailableVariant = variants.some((variant) => variant.active !== false && variant.stock > 0);

  const existingItem = items.find(
    (item) => item.listing_id === listing.id && (item.variant_id || null) === (selectedVariant?.id || null)
  );
  const currentCartQty = existingItem?.quantity || 0;
  const maxQty = selectedVariant ? selectedVariant.stock : (hasVariants ? 0 : listing.stock ?? 0);
  const isOutOfStock = hasVariants ? (selectedVariant ? selectedVariant.stock <= 0 : !hasAvailableVariant) : maxQty <= 0;

  const promptOptionSelection = () => {
    onRequireVariantSelect?.();
    toast.error('Choisissez d’abord une option (taille, pointure, couleur...)');
  };

  const handleAddToCart = async () => {
    if (hasVariants && !selectedVariant) {
      promptOptionSelection();
      return;
    }
    setAdding(true);
    try {
      if (maxQty <= 0) {
        haptic('error');
      toast.error('Rupture de stock');
        return;
      }
      await addToCart({
        listingId: listing.id,
        listingTitle: listing.title,
        listingPrice: selectedVariant?.price ?? listing.price,
        listingPhoto: listing.photos?.[0] || '',
        maxQty,
        qty: 1,
        variant: selectedVariant ? { id: selectedVariant.id, label: selectedVariant.label } : undefined,
      });
      haptic('success');
      toast.success('Ajouté au panier');
    } catch (err: unknown) {
      haptic('error');
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'ajout");
    } finally {
      setAdding(false);
    }
  };

  const handleBuyNow = () => {
    if (hasVariants && !selectedVariant) {
      promptOptionSelection();
      return;
    }
    const variantQuery = selectedVariant?.id ? `?variant=${encodeURIComponent(selectedVariant.id)}` : '';
    navigate(`/checkout/${listing.id}${variantQuery}`, { state: { variantId: selectedVariant?.id } });
  };

  const solid = 'bg-[#FF9800] text-white hover:bg-[#F57C00]';
  const soft = 'bg-[#FFF4E6] text-[#E65100] hover:bg-[#FFE0B2]';
  const action =
    'flex h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl px-3 text-[15px] font-bold transition-colors active:scale-[0.98] disabled:opacity-50';

  // Déjà au panier : on règle la quantité, puis on va au panier.
  if (currentCartQty > 0 && existingItem) {
    return (
      <div className="flex w-full items-center gap-2.5">
        <div className="flex h-[54px] shrink-0 items-center rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] text-[#E65100]">
          <button
            type="button"
            onClick={() =>
              void (currentCartQty <= 1 ? removeFromCart(existingItem.id) : updateQuantity(existingItem.id, currentCartQty - 1, maxQty))
            }
            className="flex h-full w-12 items-center justify-center"
            aria-label={currentCartQty <= 1 ? 'Retirer du panier' : 'Une de moins'}
          >
            {currentCartQty <= 1 ? <Trash2 className="h-[18px] w-[18px]" /> : <Minus className="h-[18px] w-[18px]" />}
          </button>
          <span className="min-w-6 text-center text-base font-bold tabular-nums text-gray-900">{currentCartQty}</span>
          <button
            type="button"
            onClick={() => void updateQuantity(existingItem.id, currentCartQty + 1, maxQty)}
            disabled={currentCartQty >= maxQty}
            className="flex h-full w-12 items-center justify-center disabled:opacity-30"
            aria-label="Une de plus"
          >
            <Plus className="h-[18px] w-[18px]" />
          </button>
        </div>
        <Link to="/panier" className={`${action} ${solid} no-underline`}>
          <ShoppingCart className="h-[18px] w-[18px]" />
          Voir le panier
        </Link>
      </div>
    );
  }

  return (
    <div className="flex w-full items-center gap-2.5">
      <button
        type="button"
        onClick={handleAddToCart}
        disabled={isOutOfStock || adding}
        className={`${action} ${listing.accepts_delivery ? soft : solid}`}
      >
        {adding ? 'Ajout…' : 'Ajouter au panier'}
      </button>
      {listing.accepts_delivery && (
        <button type="button" onClick={handleBuyNow} disabled={isOutOfStock} className={`${action} ${solid}`}>
          Acheter
        </button>
      )}
    </div>
  );
};
