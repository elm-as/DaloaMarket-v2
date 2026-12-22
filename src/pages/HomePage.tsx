import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, Plus, Search } from 'lucide-react';

import { useSEO } from '../hooks/useSEO';
import { useHomeFeed } from '../hooks/useHomeFeed';
import { CATEGORIES } from '../lib/utils';
import { getCategoryById, getCategoryPath } from '../lib/categoryCatalog';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { SectionHeader } from '../components/ui/SectionHeader';
import ListingCard from '../components/listings/ListingCard';
import ListingCardSkeleton from '../components/listings/ListingCardSkeleton';
import { HomeForYouSection } from '../components/home/HomeForYouSection';
import { PromoBannersCarousel } from '../components/home/PromoBannersCarousel';
import { WebFlashDealsSection } from '../components/home/WebFlashDealsSection';
import {
  CATEGORY_STYLE,
  HomeBottomBanners,
  HomeCategoryStrip,
  HomeLocationWarning,
} from '../components/home/HomeHeroAndCategories';
import { HomeActiveOrderCard } from '../components/home/HomeActiveOrderCard';
import { HomeShortcuts } from '../components/home/HomeShortcuts';
import { DistrictSheet } from '../components/home/DistrictSheet';
import { useSupabase } from '../hooks/useSupabase';
import { FestiveGreetingCard } from '../components/home/FestiveGreetingCard';

const HomePage: React.FC = () => {
  useSEO('Accueil', {
    description: "Achetez et vendez à Daloa (Côte d'Ivoire) en toute simplicité sur DaloaMarket. Publiez des annonces gratuitement et trouvez des bonnes affaires locales près de chez vous.",
    keywords: "DaloaMarket, acheter Daloa, vendre Daloa, Côte d'Ivoire, petites annonces, marketplace locale, e-commerce Daloa, Côte d'Ivoire marketplace",
    canonical: 'https://daloamarket.com',
  });

  const navigate = useNavigate();
  const { user } = useSupabase();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const {
    listings,
    loading,
    error,
    showLocationWarning,
    fetchListings,
    forYouRecommendations,
    mapToListingCard,
  } = useHomeFeed(selectedCategory);

  const currentCategoryObj = CATEGORIES.find((cat) => cat.id === selectedCategory);

  const browseAllPath = useCallback(() => {
    if (selectedCategory === 'all') return '/search';
    const target = getCategoryById(selectedCategory);
    return target ? getCategoryPath(target) : `/search?category=${selectedCategory}`;
  }, [selectedCategory]);

  return (
    <div className="min-h-screen">
      {!user && <DistrictSheet firstVisit />}
      <HomeLocationWarning
        show={showLocationWarning}
        onConfigure={() => navigate('/settings?tab=boutique')}
      />

      <div className="mx-auto max-w-[1440px] space-y-3 px-4 pt-3 lg:space-y-5 lg:px-8 lg:pt-6">
        {/* Ordinateur, visiteur : une phrase qui dit ce qu'est le site (maquette Web : accueil) */}
        {!user && (
          <div className="hidden lg:block">
            <h1 className="text-[22px] font-extrabold text-gray-900">Achetez et vendez à Daloa, livré chez vous</h1>
            <p className="mt-0.5 text-sm text-gray-600">Mobile Money : votre argent est gardé jusqu’à la livraison. Espèces possibles.</p>
          </div>
        )}

        <HomeActiveOrderCard />

        <HomeCategoryStrip
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
        />
      </div>

      {/* Même ordre que l'application : catégories, carrousel, puis les annonces. */}
      {selectedCategory === 'all' && <PromoBannersCarousel />}

      {selectedCategory === 'all' && forYouRecommendations.length > 0 && !loading && (
        <HomeForYouSection recommendations={forYouRecommendations} />
      )}

      {selectedCategory === 'all' && <WebFlashDealsSection />}

      {selectedCategory === 'all' && (
        <>
          <div className="mx-auto max-w-[1440px] space-y-3 px-4 pb-2 pt-2 lg:px-8">
            <HomeShortcuts />
          </div>
          <div className="mx-auto max-w-[1440px] px-4 pb-2 lg:px-8">
            <FestiveGreetingCard />
          </div>
        </>
      )}

      <section className="pb-6 pt-2">
        <div className="px-4 lg:px-8 max-w-[1440px] mx-auto">
          <SectionHeader
            title={selectedCategory === 'all' ? 'Les dernières annonces' : (currentCategoryObj?.label || 'Catégorie')}
            action={{
              label: 'Voir tout',
              to: browseAllPath(),
            }}
          />

          {loading && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-3.5 mt-1.5">
              {Array.from({ length: 8 }).map((_, i) => (
                <ListingCardSkeleton key={i} />
              ))}
            </div>
          )}

          {error && !loading && (
            <ErrorState
              message={error}
              onRetry={() => fetchListings(selectedCategory)}
            />
          )}

          {!loading && !error && listings.length === 0 && (
            <div className="bg-white rounded-3xl border border-gray-100 shadow-lg shadow-gray-200/40 p-6 sm:p-8 text-center my-2 max-w-md mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 text-primary flex items-center justify-center mx-auto mb-3 shadow-inner">
                {currentCategoryObj
                  ? (CATEGORY_STYLE[currentCategoryObj.id]?.icon || <Package className="w-5 h-5" />)
                  : <Search className="w-5 h-5" />}
              </div>
              <h3 className="text-sm font-black text-gray-900 mb-1">
                {selectedCategory === 'all'
                  ? 'Aucune annonce disponible'
                  : `Aucun article en ${currentCategoryObj?.label || selectedCategory}`}
              </h3>
              <p className="text-xs text-gray-500 mb-4 leading-relaxed">
                Soyez le premier à vendre ici.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 justify-center">
                <Button
                  color="primary"
                  size="sm"
                  onClick={() => navigate('/create-listing')}
                  className="rounded-xl shadow-xs font-black text-xs h-10"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Publier une annonce
                </Button>
                <Button
                  variant="outlined"
                  size="sm"
                  onClick={() => setSelectedCategory('all')}
                  className="rounded-xl font-bold text-xs h-10 border-gray-200 text-gray-700"
                >
                  Toutes les annonces
                </Button>
              </div>
            </div>
          )}

          {!loading && !error && listings.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-3.5 mt-1.5">
              {listings.map((listing, index) => (
                <ListingCard
                  key={listing.id}
                  listing={mapToListingCard(listing)}
                  index={index}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <HomeBottomBanners />
    </div>
  );
};

export default HomePage;
