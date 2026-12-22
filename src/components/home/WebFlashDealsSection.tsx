import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatPrice, getOptimizedImageUrl } from '../../lib/utils';

interface FlashDealItem {
  id: string;
  title: string;
  price: number;
  original_price: number | null;
  photos: string[] | null;
  district: string | null;
  stock: number | null;
  boosted_until: string | null;
}

/**
 * Bandeau horizontal d'offres promotionnelles et articles mis en avant.
 */
export const WebFlashDealsSection: React.FC = () => {
  const navigate = useNavigate();
  const [deals, setDeals] = useState<FlashDealItem[]>([]);

  const fetchFlashDeals = useCallback(async () => {
    const nowIso = new Date().toISOString();
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('id, title, price, original_price, photos, district, stock, boosted_until')
        .eq('status', 'active')
        .not('photos', 'eq', '{}')
        .or(`boosted_until.gt.${nowIso},original_price.gt.0`)
        .order('boosted_until', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(8);

      if (!error && data) {
        const realPromos = (data as FlashDealItem[]).filter(
          (item) =>
            (item.boosted_until && item.boosted_until > nowIso) ||
            (item.original_price != null && item.original_price > item.price)
        );
        setDeals(realPromos);
      }
    } catch (err) {
      console.warn('WebFlashDealsSection load warning:', err);
    }
  }, []);

  useEffect(() => {
    void fetchFlashDeals();
  }, [fetchFlashDeals]);

  if (deals.length === 0) return null;

  return (
    <section id="flash-deals-section" aria-label="Offres promotionnelles" className="px-4 pt-3 pb-1">
      <div className="mx-auto max-w-2xl lg:max-w-[1376px]">
        <h2 className="mb-2 text-base font-bold tracking-tight text-gray-900 sm:text-lg">Promotions et articles en vedette</h2>
        <div className="no-scrollbar flex items-stretch gap-3 overflow-x-auto pb-1">
          {deals.map((item) => {
            const photo = item.photos?.[0] || '';
            const hasDiscount = item.original_price != null && item.original_price > item.price;
            const discountPercent = hasDiscount
              ? Math.min(90, Math.max(5, Math.round(((item.original_price! - item.price) / item.original_price!) * 100)))
              : null;

            return (
              <button
                key={`web-flash-${item.id}`}
                type="button"
                onClick={() => navigate(`/listings/${item.id}`)}
                className="group flex w-40 sm:w-44 shrink-0 flex-col overflow-hidden rounded-xl border border-gray-200/80 bg-white text-left transition-all hover:border-[#FFE0B2] hover:shadow-sm"
              >
                <div className="relative h-32 w-full overflow-hidden bg-gray-100">
                  {photo ? (
                    <img
                      src={getOptimizedImageUrl(photo, 360)}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : null}

                  {discountPercent ? (
                    <span className="absolute left-2 top-2 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                      -{discountPercent}%
                    </span>
                  ) : (
                    <span className="absolute left-2 top-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-gray-900">
                      Vedette
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-2.5 gap-1.5">
                  <div>
                    <p className="line-clamp-1 text-xs font-semibold text-gray-900 group-hover:text-[#E65100]">
                      {item.title}
                    </p>
                    <div className="mt-1 flex items-baseline gap-1.5 tabular-nums flex-wrap">
                      <span className="text-base font-extrabold text-[#E65100] whitespace-nowrap">
                        {formatPrice(item.price)}
                      </span>
                      {hasDiscount && (
                        <span className="text-[10px] font-medium text-gray-400 line-through whitespace-nowrap">
                          {formatPrice(item.original_price!)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 text-[10px] text-gray-500">
                    <MapPin className="h-3 w-3 shrink-0 text-gray-400" />
                    <span className="truncate">{item.district || 'Daloa'}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
