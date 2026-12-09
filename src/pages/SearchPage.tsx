import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  SlidersHorizontal,
  SearchX,
  ArrowUpDown,
} from 'lucide-react';


import { useListingFeed, type ListingFeedRow } from '../hooks/useListingFeed';
import { useSEO } from '../hooks/useSEO';
import { getConditionLabel, getCategoryLabel, cn } from '../lib/utils';
import { Chip } from '../components/ui/Chip';
import { EmptyState } from '../components/ui/EmptyState';
import { useCart } from '../contexts/CartContext';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import ListingCard from '../components/listings/ListingCard';
import ListingCardSkeleton from '../components/listings/ListingCardSkeleton';
import { SearchBar } from '../components/search/SearchBar';
import FilterSheet from '../components/search/FilterSheet';
import type { FilterValues } from '../components/search/FilterSheet';
import FilterPanel from '../components/search/FilterPanel';
import { SearchAlertCard } from '../components/search/SearchAlertCard';
import { useDistrict } from '../lib/district';
import type { ListingFull } from '../types/listing';
import { userBehaviorService } from '../services/userBehaviorService';
import { expandSmartSearch } from '../lib/smartSearchEngine';
import { Sparkles } from 'lucide-react';

const DEFAULT_FILTERS: FilterValues = {
  category: '',
  condition: '',
  district: '',
  priceMin: '',
  priceMax: '',
};

type ListingData = ListingFeedRow;

interface ListingCardMapped {
  id: string;
  title: string;
  price: number;
  photos: string[];
  created_at: string;
  district: string;
  condition: string;
  category: string;
  boosted_until: string | null;
  seller: { name: string; avatar: string | null };
  is_favorite: boolean;
  cart_qty?: number;
  stock: number;
  listing_user_id: string;
  original_price: number | null;
  variants?: { id: string; label: string; price: number | null; stock: number; active?: boolean }[];
}

type SortOption = 'recent' | 'price_asc' | 'price_desc';

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'recent', label: 'Plus recent' },
  { value: 'price_asc', label: 'Prix croissant' },
  { value: 'price_desc', label: 'Prix decroissant' },
];

const PAGE_SIZE = 12;

interface SearchPageProps {
  defaultCategory?: string;
  categoryLabel?: string;
}



const SearchPage: React.FC<SearchPageProps> = ({ defaultCategory, categoryLabel }) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const urlQuery = searchParams.get('q') || '';
  const urlCategory = defaultCategory || searchParams.get('category') || '';
  const urlCondition = searchParams.get('condition') || '';
  const urlDistrict = searchParams.get('district') || '';
  const urlPriceMin = searchParams.get('priceMin') || '';
  const urlPriceMax = searchParams.get('priceMax') || '';
  const urlSort = (searchParams.get('sort') as SortOption) || 'recent';

  const pageTitleText = categoryLabel 
    ? `${categoryLabel} à Daloa` 
    : urlQuery 
      ? `Recherche "${urlQuery}" à Daloa` 
      : 'Rechercher des annonces à Daloa';

  const pageDescText = urlQuery
    ? `Résultats de recherche pour "${urlQuery}" sur DaloaMarket à Daloa (Côte d'Ivoire). Trouve les meilleures annonces locales.`
    : categoryLabel
      ? `Consultez les meilleures annonces pour ${categoryLabel} à Daloa.`
      : 'Recherchez parmi des milliers d\'annonces de produits, véhicules, téléphones et mode à Daloa.';

  useSEO(pageTitleText, {
    description: pageDescText,
    keywords: `recherche DaloaMarket, annonces Daloa, ${urlQuery}, ${categoryLabel || 'marketplace Daloa'}`,
    canonical: 'https://daloamarket.com/search',
  });

  const [query, setQuery] = useState(urlQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(urlQuery);
  const [filters, setFilters] = useState<FilterValues>({
    category: urlCategory,
    condition: urlCondition,
    district: urlDistrict,
    priceMin: urlPriceMin,
    priceMax: urlPriceMax,
  });
  const [sort, setSort] = useState<SortOption>(urlSort);

  // Synchronisation lors de la navigation retour/avant du navigateur
  useEffect(() => {
    const currentQ = searchParams.get('q') || '';
    setQuery(currentQ);
    setDebouncedQuery(currentQ);
    setFilters({
      category: defaultCategory || searchParams.get('category') || '',
      condition: searchParams.get('condition') || '',
      district: searchParams.get('district') || '',
      priceMin: searchParams.get('priceMin') || '',
      priceMax: searchParams.get('priceMax') || '',
    });
    setSort((searchParams.get('sort') as SortOption) || 'recent');
  }, [searchParams, defaultCategory]);

  const { items: cartItems } = useCart();
  const cartQtyByListingId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of cartItems) {
      map[item.listing_id] = (map[item.listing_id] || 0) + item.quantity;
    }
    return map;
  }, [cartItems]);
  const [filterOpen, setFilterOpen] = useState(false);

  // Debounce query (300ms) et mise à jour de l'URL pour persistance
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      if (query.trim().length >= 2) {
        userBehaviorService.trackSearch(query.trim());
      }

      // Mettre à jour l'URL sans recharger la page
      const nextParams = new URLSearchParams();
      if (query.trim()) nextParams.set('q', query.trim());
      if (filters.category) nextParams.set('category', filters.category);
      if (filters.condition) nextParams.set('condition', filters.condition);
      if (filters.district) nextParams.set('district', filters.district);
      if (filters.priceMin) nextParams.set('priceMin', filters.priceMin);
      if (filters.priceMax) nextParams.set('priceMax', filters.priceMax);
      if (sort !== 'recent') nextParams.set('sort', sort);

      setSearchParams(nextParams, { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [query, filters, sort, setSearchParams]);

  // Expansion sémantique & Tolérance aux fautes (Fuzzy Search)
  const searchExpansion = useMemo(() => {
    return expandSmartSearch(debouncedQuery);
  }, [debouncedQuery]);

  const {
    listings,
    loading,
    loadingMore,
    error,
    totalCount,
    hasMore,
    loadMore,
    refetch,
  } = useListingFeed({
    filters,
    sort,
    pageSize: PAGE_SIZE,
    query: debouncedQuery,
    ftsQueryString: searchExpansion.ftsQueryString,
  });

  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  // IntersectionObserver
  useEffect(() => {
    if (observerRef.current) {
      observerRef.current.disconnect();
    }
    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !loadingMore) {
          loadMore();
        }
      },
      { threshold: 0.1 }
    );
    if (loadMoreRef.current) {
      observerRef.current.observe(loadMoreRef.current);
    }
    return () => {
      observerRef.current?.disconnect();
    };
  }, [hasMore, loading, loadingMore, loadMore]);

  const mapToListingCard = (l: ListingData): ListingCardMapped => ({
    id: l.id,
    title: l.title,
    price: l.price,
    photos: l.photos || [],
    created_at: l.created_at,
    district: l.district,
    condition: l.condition,
    category: l.category,
    boosted_until: l.boosted_until,
    stock: l.stock || 1,
    listing_user_id: l.user_id,
    original_price: l.original_price || null,
    variants: l.variants || [],
    seller: {
      name: l.users?.full_name || 'Anonyme',
      avatar: l.users?.avatar_url || null,
    },
    is_favorite: false,
    cart_qty: cartQtyByListingId[l.id] || 0,
  });

  const handleApplyFilters = (newFilters: FilterValues) => {
    setFilters(newFilters);
  };

  const removeFilter = (key: keyof FilterValues) => {
    setFilters((prev) => ({ ...prev, [key]: '' }));
  };

  const activeFilterChips: { key: string; label: string }[] = [];
  if (filters.category) {
    activeFilterChips.push({ key: 'category', label: getCategoryLabel(filters.category) });
  }
  if (filters.condition) {
    activeFilterChips.push({ key: 'condition', label: getConditionLabel(filters.condition) });
  }
  if (filters.district) {
    activeFilterChips.push({ key: 'district', label: filters.district });
  }

  // Raccourcis de la maquette Explorer : ils remplissent les mêmes filtres que le panneau.
  const myDistrict = useDistrict();
  const quickChips: { key: keyof FilterValues; label: string; on: boolean; toggle: () => void }[] = [
    {
      key: 'priceMax',
      label: 'Moins de 20 000 F',
      on: filters.priceMax === '20000',
      toggle: () => setFilters((p) => ({ ...p, priceMax: p.priceMax === '20000' ? '' : '20000' })),
    },
    ...(myDistrict
      ? [{
          key: 'district' as const,
          label: myDistrict,
          on: filters.district === myDistrict,
          toggle: () => setFilters((p) => ({ ...p, district: p.district === myDistrict ? '' : myDistrict })),
        }]
      : []),
    {
      key: 'condition',
      label: 'Neuf',
      on: filters.condition === 'new',
      toggle: () => setFilters((p) => ({ ...p, condition: p.condition === 'new' ? '' : 'new' })),
    },
  ];

  // Fin de liste « Pas trouvé ? » : alerte sur la recherche (maquette Explorer).
  const alertCard = (
    <SearchAlertCard
      query={debouncedQuery}
      category={filters.category || null}
      district={filters.district || null}
      maxPrice={filters.priceMax ? Number(filters.priceMax) : null}
    />
  );

  return (
    <div className="min-h-screen bg-[#F8F9FA]">
      {/* En-tête clair (maquette Explorer) : recherche, Filtres, puis des raccourcis */}
      <div className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 px-4 pb-3 pt-4 backdrop-blur lg:top-[72px]">
        <h1 className="mb-2.5 text-2xl font-extrabold text-gray-900 lg:hidden">Explorer</h1>
        <div className="flex items-center gap-2.5">
          <div className="flex-1">
            <SearchBar value={query} onChange={setQuery} placeholder="Chercher un article, une boutique" />
          </div>
          <button
            onClick={() => setFilterOpen(true)}
            className={cn(
              'lg:hidden relative flex min-h-[48px] items-center gap-1.5 rounded-2xl border px-3.5 text-sm font-semibold',
              activeFilterChips.length > 0 ? 'border-[#FF9800] bg-[#FFF4E6] text-[#BF360C]' : 'border-gray-200 bg-white text-gray-900'
            )}
            aria-label="Filtres"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filtres</span>
            {activeFilterChips.length > 0 && (
              <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FF9800] px-1 text-[10px] font-bold text-white">
                {activeFilterChips.length}
              </span>
            )}
          </button>
        </div>

        <div className="no-scrollbar mt-2.5 flex gap-2 overflow-x-auto pb-0.5">
          {quickChips.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={c.toggle}
              aria-pressed={c.on}
              className={cn(
                'h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold',
                c.on ? 'border-[#FF9800] bg-[#FFF4E6] text-[#BF360C]' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
              )}
            >
              {c.label}
            </button>
          ))}
          {activeFilterChips
            .filter((chip) => !quickChips.some((q) => q.key === chip.key && q.on))
            .map((chip) => (
              <Chip key={chip.key} selected color="primary" size="sm" onDelete={() => removeFilter(chip.key as keyof FilterValues)}>
                {chip.label}
              </Chip>
            ))}
        </div>
      </div>

      {/* MOBILE FILTER SHEET */}
      <FilterSheet
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onApply={handleApplyFilters}
      />

      {/* CONTENT AREA */}
      <div className="w-full max-w-2xl lg:max-w-none mx-auto lg:px-6">
      <div className="lg:flex lg:gap-6 lg:px-6">
        {/* DESKTOP FILTER PANEL */}
        <div className="hidden lg:block lg:w-60 lg:flex-shrink-0 lg:pt-4">
          <FilterPanel filters={filters} onApply={handleApplyFilters} />
        </div>

        {/* RESULTS */}
        <div className="flex-1 min-w-0 px-4 py-5">
          {/* Sort + count bar */}
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-[13px] text-gray-600">
              {loading ? (
                <span className="inline-block w-32 h-4 bg-gray-200 rounded animate-pulse" />
              ) : !error ? (
                `${totalCount.toLocaleString('fr-FR')} résultat${totalCount !== 1 ? 's' : ''} à Daloa`
              ) : null}
            </p>
            <div className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-2.5">
              <ArrowUpDown className="h-4 w-4 text-[var(--color-on-surface-variant)]" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                className="text-xs font-bold bg-transparent border-none text-gray-700 cursor-pointer focus:outline-none max-w-[120px]"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Smart Typo & Synonym Correction Notice */}
          {searchExpansion.isCorrected && debouncedQuery && !loading && (
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-orange-50/90 border border-orange-200/70 rounded-2xl text-xs text-gray-800 mb-4 shadow-2xs">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-orange-600 shrink-0" />
                <span>
                  Résultats pour <strong className="text-gray-900 font-extrabold">{searchExpansion.correctedQuery}</strong>
                  <span className="text-gray-500 ml-1.5">(recherché : <em>"{searchExpansion.originalQuery}"</em>)</span>
                </span>
              </div>
              {searchExpansion.expandedTerms.length > 1 && (
                <span className="text-[10px] bg-white px-2 py-0.5 rounded-lg text-orange-700 font-bold border border-orange-100 hidden sm:inline">
                  Synonymes inclus
                </span>
              )}
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <ListingCardSkeleton key={i} />
              ))}
            </div>
          )}

          {/* Error */}
          {error && !loading && (
            <ErrorState
              message={error}
              onRetry={refetch}
            />
          )}

          {/* Empty */}
          {!loading && !error && listings.length === 0 && (
            <EmptyState
              icon={<SearchX className="w-16 h-16 opacity-40" />}
              title="Rien pour cette recherche"
              description="Essayez un autre mot ou retirez un filtre."
            />
          )}
          {!loading && !error && listings.length === 0 && alertCard}

          {/* Results grid */}
          {!loading && !error && listings.length > 0 && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-4">
                {listings.map((listing, index) => (
                  <ListingCard
                    key={listing.id}
                    listing={mapToListingCard(listing)}
                    index={index}
                  />
                ))}
              </div>

              {/* Infinite scroll trigger */}
              <div ref={loadMoreRef} className="py-8 flex justify-center">
                {loadingMore && <LoadingSpinner size="md" />}
              </div>
              {!hasMore && !loadingMore && alertCard}
            </>
          )}
        </div>
      </div>
      </div>

      {/* Petit espace de respiration (le padding bottom de la nav est géré par AppLayout) */}
      <div className="h-4 lg:hidden" />
    </div>
  );
};

export default SearchPage;