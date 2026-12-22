import React, { useEffect, useState, useCallback } from 'react';
import { useSupabase } from '../hooks/useSupabase';
import { supabase } from '../lib/supabase';
import { PUBLIC_USER_COLUMNS, attachContactPhones } from '../lib/contacts';
import { cn, formatDate, extractUuid, formatShopShareText, shareWithImage, getSellerPath, getSellerShareUrl, formatWhatsAppPhone } from '../lib/utils';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Avatar } from '../components/profile/Avatar';
import ProBadge from '../components/profile/ProBadge';
import { ListingCard } from '../components/listings/ListingCard';
import WhatsAppIcon from '../components/ui/WhatsAppIcon';
import { userBehaviorService } from '../services/userBehaviorService';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Star,
  MessageSquare,
  Store,
  Package,
  Share2,
  ShieldCheck,
  Truck,
  Info,
  HandCoins,
  BellPlus,
  BellRing,
} from 'lucide-react';
import { useSEO } from '../hooks/useSEO';
import { PersonMenu } from '../components/common/PersonMenu';
import { useUserBlock } from '../lib/userBlocks';
import { useShopFollow } from '../hooks/useShopFollow';
import { usePhase } from '../contexts/PhaseContext';
import { affiliatedDeliverersService, type SellerDeliverySettings } from '../services/affiliatedDeliverersService';

interface SellerProfile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  district: string | null;
  rating: number | null;
  pro_until: string | null;
  created_at: string;
  shop_name: string | null;
  shop_description: string | null;
  shop_banner_url: string | null;
  shop_logo_url: string | null;
  shop_theme_color: string | null;
  shop_slug: string | null;
}

interface SellerListing {
  id: string;
  title: string;
  price: number;
  photos: string[];
  created_at: string;
  district: string;
  condition: string;
  category: string;
  boosted_until: string | null;
  status: string;
  user_id: string;
  variants?: { id: string; label: string; price: number | null; stock: number; active?: boolean }[];
}

interface Review {
  id: string;
  rating: number;
  comment: string;
  created_at: string;
  reviewer: {
    full_name: string | null;
    avatar_url: string | null;
  } | null;
}

interface CachedSeller {
  seller: SellerProfile;
  listings: SellerListing[];
  reviews: Review[];
  deliverySettings: SellerDeliverySettings | null;
  timestamp: number;
}

type TabType = 'listings' | 'reviews' | 'about';

const sellerProfileCache = new Map<string, CachedSeller>();
const SELLER_CACHE_TTL_MS = 2 * 60 * 1000;

const SellerProfilePage: React.FC = () => {
  const { sellerId } = useParams<{ sellerId: string }>();
  const navigate = useNavigate();
  const { user } = useSupabase();

  const cached = sellerId ? sellerProfileCache.get(sellerId) : undefined;

  const [seller, setSeller] = useState<SellerProfile | null>(() => cached?.seller || null);
  const { isBlocked, setBlocked } = useUserBlock(user?.id, seller?.id);
  const follow = useShopFollow(user?.id, seller?.id);
  const [listings, setListings] = useState<SellerListing[]>(() => cached?.listings || []);
  const [reviews, setReviews] = useState<Review[]>(() => cached?.reviews || []);
  const [deliverySettings, setDeliverySettings] = useState<SellerDeliverySettings | null>(() => cached?.deliverySettings || null);
  const [loading, setLoading] = useState(() => !cached);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('listings');

  const shopTitle = seller?.shop_name || seller?.full_name || 'Boutique';
  const isPro = seller?.pro_until ? new Date(seller.pro_until) > new Date() : false;
  const { phaseConfig } = usePhase();
  // Ce que l'acheteur pourra réellement choisir au paiement (même règle que le checkout).
  const codAvailable = isPro || Boolean(phaseConfig.allow_cod_for_all);
  const themeColor = seller?.shop_theme_color || '#FF7F00';

  const storeSchema = seller
    ? {
        '@context': 'https://schema.org',
        '@type': isPro ? 'Store' : 'LocalBusiness',
        name: shopTitle,
        description:
          seller.shop_description ||
          `Boutique de ${seller.full_name || 'vendeur'} sur DaloaMarket à Daloa`,
        url: `https://daloamarket.com${getSellerPath(seller.id, seller.shop_slug)}`,
        image:
          seller.shop_logo_url ||
          seller.shop_banner_url ||
          seller.avatar_url ||
          'https://daloamarket.com/web-app-manifest-512x512.png',
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'Daloa',
          addressRegion: 'Haut-Sassandra',
          addressCountry: 'CI',
        },
        aggregateRating: seller.rating
          ? {
              '@type': 'AggregateRating',
              ratingValue: seller.rating,
              reviewCount: reviews.length || 1,
            }
          : undefined,
      }
    : undefined;

  useSEO(`${shopTitle} : Boutique sur DaloaMarket`, {
    description:
      seller?.shop_description ||
      `Découvrez les annonces et articles de la boutique ${shopTitle} sur DaloaMarket à Daloa (Côte d'Ivoire).`,
    keywords: `${shopTitle}, boutique Daloa, annonces ${shopTitle}, e-commerce Daloa, Côte d'Ivoire`,
    ogTitle: `${shopTitle} sur DaloaMarket`,
    ogDescription:
      seller?.shop_description ||
      `Boutique officielle de ${shopTitle} à Daloa. Vente en ligne et de proximité.`,
    ogImage: seller?.shop_logo_url || seller?.shop_banner_url || seller?.avatar_url || undefined,
    canonical: seller ? `https://daloamarket.com${getSellerPath(seller.id, seller.shop_slug)}` : undefined,
    jsonLd: storeSchema,
  });

  const fetchSellerData = useCallback(async () => {
    if (!sellerId) return;

    const cachedData = sellerProfileCache.get(sellerId);
    const isFresh = cachedData && (Date.now() - cachedData.timestamp < SELLER_CACHE_TTL_MS);

    if (cachedData) {
      setSeller(cachedData.seller);
      setListings(cachedData.listings);
      setReviews(cachedData.reviews);
      setDeliverySettings(cachedData.deliverySettings);
      setLoading(false);
      if (isFresh) return;
    } else {
      setLoading(true);
    }

    setError(null);

    try {
      let sellerData: SellerProfile | null = null;
      const targetUuid = extractUuid(sellerId);

      if (targetUuid) {
        const { data } = await supabase.from('users').select(PUBLIC_USER_COLUMNS).eq('id', targetUuid).maybeSingle();
        sellerData = data as any;
      } else if (sellerId) {
        // Essayer d'abord par shop_slug (URLs lisibles /shop/mon-slug)
        const { data: slugMatch } = await supabase
          .from('users')
          .select(PUBLIC_USER_COLUMNS)
          .eq('shop_slug' as any, sellerId)
          .maybeSingle();
        if (slugMatch) {
          sellerData = slugMatch as any;
        } else {
          // Fallback par shop_name
          const { data: shopMatch } = await supabase
            .from('users')
            .select(PUBLIC_USER_COLUMNS)
            .ilike('shop_name', sellerId)
            .maybeSingle();
          if (shopMatch) {
            sellerData = shopMatch as any;
          } else {
            // Fallback par short-id (8 premiers chars de l'UUID)
            const cleanPrefix = (sellerId.split('-').pop() || sellerId).toLowerCase().replace(/[^a-f0-9]/g, '');
            if (cleanPrefix && cleanPrefix.length >= 4) {
              const minRaw = cleanPrefix.padEnd(32, '0');
              const maxRaw = cleanPrefix.padEnd(32, 'f');
              const minUuid = `${minRaw.slice(0, 8)}-${minRaw.slice(8, 12)}-${minRaw.slice(12, 16)}-${minRaw.slice(16, 20)}-${minRaw.slice(20, 32)}`;
              const maxUuid = `${maxRaw.slice(0, 8)}-${maxRaw.slice(8, 12)}-${maxRaw.slice(12, 16)}-${maxRaw.slice(16, 20)}-${maxRaw.slice(20, 32)}`;

              const { data: rangeSeller } = await supabase
                .from('users')
                .select(PUBLIC_USER_COLUMNS)
                .gte('id', minUuid)
                .lte('id', maxUuid)
                .limit(1)
                .maybeSingle();

              if (rangeSeller) {
                sellerData = rangeSeller as any;
              } else {
                try {
                  const { data: rpcSellers } = await (supabase.rpc as any)(
                    'get_seller_by_short_id',
                    { p_id: cleanPrefix }
                  );
                  const rpcItems = (rpcSellers as any[]) || [];
                  if (rpcItems.length > 0) {
                    sellerData = rpcItems[0] as any;
                  }
                } catch (e) {
                  console.warn('[SellerProfile] RPC fallback failed:', e);
                }
              }
            }
          }
        }
      }

      if (!sellerData) throw new Error('Vendeur introuvable');
      // Téléphone du bouton WhatsApp : via get_contact_phones (vendeur en ligne).
      await attachContactPhones([sellerData as any]);
      const finalSeller = sellerData as unknown as SellerProfile;
      setSeller(finalSeller);

      const targetUserId = sellerData.id;

      // Fetch delivery settings (Cash on delivery, etc.)
      let finalDeliverySettings: SellerDeliverySettings | null = null;
      try {
        finalDeliverySettings = await affiliatedDeliverersService.getSellerDeliverySettings(targetUserId);
        setDeliverySettings(finalDeliverySettings);
      } catch (e) {
        console.warn('Could not fetch delivery settings:', e);
      }

      const { data: listingsData, error: listingsError } = await supabase
        .from('listings')
        .select('*')
        .eq('user_id', targetUserId)
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (listingsError) throw listingsError;
      const finalListings = (listingsData || []) as unknown as SellerListing[];
      setListings(finalListings);

      const { data: reviewsData, error: reviewsError } = await supabase
        .from('reviews')
        .select('*, reviewer:users!reviews_reviewer_id_fkey(full_name, avatar_url)')
        .eq('reviewed_id', targetUserId)
        .order('created_at', { ascending: false });

      if (reviewsError) throw reviewsError;
      const finalReviews = (reviewsData || []) as unknown as Review[];
      setReviews(finalReviews);

      // Save to cache
      sellerProfileCache.set(sellerId, {
        seller: finalSeller,
        listings: finalListings,
        reviews: finalReviews,
        deliverySettings: finalDeliverySettings,
        timestamp: Date.now(),
      });
    } catch (err) {
      console.error('Error fetching seller data:', err);
      if (!cachedData) {
        setError('Impossible de charger le profil du vendeur.');
      }
    } finally {
      setLoading(false);
    }
  }, [sellerId]);

  useEffect(() => {
    fetchSellerData();
  }, [fetchSellerData]);

  const handleContact = () => {
    if (!seller) return;
    if (!user) {
      navigate('/login', { state: { from: window.location.pathname } });
      return;
    }
    const listingId = listings[0]?.id;
    if (!listingId) return;
    userBehaviorService.trackInteraction({ type: 'contact', channel: 'message', source: 'shop' });
    navigate(`/messages/${listingId}/${seller.id}`);
  };

  const handleFollow = async () => {
    if (!seller) return;
    if (!user) {
      navigate('/login', { state: { from: window.location.pathname } });
      return;
    }
    try {
      await follow.setFollowing(!follow.isFollowing);
    } catch {
      toast.error('Ça n’a pas marché. Vérifiez votre connexion et réessayez.');
    }
  };

  const handleShareShop = async () => {
    if (!seller) return;
    const { title, text } = formatShopShareText({
      ...seller,
      listing_count: listings.length,
      cash_on_delivery: codAvailable || false,
    });
    const imageUrl = seller.shop_logo_url || seller.shop_banner_url || seller.avatar_url || null;
    const res = await shareWithImage(title, text, imageUrl);
    if (res.copied) {
      toast.success('Lien et texte de la boutique copiés ! (Faites Coller pour partager)', {
        duration: 4000,
      });
    }
  };

  const renderStars = (rating: number) => {
    return Array.from({ length: 5 }).map((_, i) => (
      <Star
        key={i}
        className={cn(
          'w-3.5 h-3.5',
          i < Math.round(rating) ? 'text-amber-400 fill-amber-400' : 'text-gray-200'
        )}
      />
    ));
  };

  const listingCardData = listings.map((listing) => ({
    id: listing.id,
    title: listing.title,
    price: listing.price,
    photos: listing.photos || [],
    created_at: listing.created_at,
    district: listing.district,
    condition: listing.condition,
    category: listing.category,
    boosted_until: listing.boosted_until,
    seller: {
      name: seller?.full_name || 'Vendeur',
      avatar: seller?.avatar_url || null,
    },
    is_favorite: false,
    stock: (listing as any).stock || 1,
    listing_user_id: listing.user_id,
    original_price: (listing as any).original_price || null,
    variants: listing.variants || [],
  }));

  if (loading) {
    return (
      <div className="w-full max-w-4xl mx-auto px-4 pt-6 space-y-4">
        <Skeleton height="180px" rounded="lg" className="rounded-3xl" />
        <Skeleton height="140px" rounded="lg" className="rounded-3xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} height="220px" rounded="lg" className="rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !seller) {
    return (
      <div className="w-full max-w-2xl mx-auto px-4 pt-12">
        <ErrorState message={error || 'Vendeur introuvable.'} onRetry={fetchSellerData} />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-32">
      {/* ── 1. IMMERSIVE HERO BANNER ── */}
      <div className="relative w-full h-44 sm:h-56 md:h-64 overflow-hidden bg-[#FFF4E6]">
        {seller.shop_banner_url ? (
          <img
            src={seller.shop_banner_url}
            alt="Bannière"
            referrerPolicy="no-referrer"
            crossOrigin="anonymous"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="h-full w-full" style={{ backgroundColor: `${themeColor}22` }} />
        )}
        {/* Floating Top Bar (Back & Share) */}
        <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between max-w-5xl mx-auto">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-11 h-11 rounded-2xl bg-white text-gray-900 flex items-center justify-center active:scale-95 transition-all shadow-md"
            aria-label="Retour"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleShareShop}
            className="ml-auto w-11 h-11 rounded-2xl bg-white text-gray-900 flex items-center justify-center active:scale-95 transition-all shadow-md"
            title="Partager la vitrine"
          >
            <Share2 className="w-4 h-4" />
          </button>
          {user?.id !== seller.id && (
            <PersonMenu
              userId={user?.id}
              personId={seller.id}
              personName={shopTitle}
              isBlocked={isBlocked}
              setBlocked={setBlocked}
              className="ml-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-gray-900 shadow-md"
            />
          )}
        </div>
      </div>

      {/* ── 2. SELLER IDENTITY OVERLAPPING CARD ── */}
      <div className="relative z-10 max-w-3xl mx-auto px-4 -mt-13 sm:-mt-15">
        {/* Floating Full Unclipped Avatar (102px Sweet Spot) */}
        <div className="relative flex justify-center z-20">
          <div
            className="rounded-full p-1 bg-white ring-4 ring-white shadow-2xl transition-transform hover:scale-105 shrink-0"
            style={{
              width: '102px',
              height: '102px',
              border: `3px solid ${themeColor}`,
              boxShadow: `0 10px 28px -4px ${themeColor}50`,
            }}
          >
            {seller.shop_logo_url || seller.avatar_url ? (
              <img
                src={seller.shop_logo_url || seller.avatar_url || ''}
                alt={shopTitle}
                referrerPolicy="no-referrer"
                crossOrigin="anonymous"
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = 'none';
                  const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                  if (fallback) fallback.style.display = 'flex';
                }}
                className="w-full h-full rounded-full object-cover bg-gray-50"
              />
            ) : null}
            <div
              className={cn(
                'w-full h-full rounded-full items-center justify-center text-white font-black text-3xl uppercase select-none',
                seller.shop_logo_url || seller.avatar_url ? 'hidden' : 'flex'
              )}
              style={{ backgroundColor: themeColor }}
            >
              {shopTitle.charAt(0)}
            </div>
          </div>
        </div>

        {/* White Card Container */}
        <div className="bg-white rounded-3xl border border-gray-100 shadow-xl shadow-gray-200/50 p-5 sm:p-7 pt-4 -mt-12 sm:-mt-13 relative">
          {/* Seller Information */}
          <div className="text-center relative z-10 pt-8 sm:pt-9 space-y-3">
            {/* Title + Badges in ONE unified line */}
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                {shopTitle}
              </h1>
              {isPro && <ProBadge size="sm" className="flex-shrink-0" />}
            </div>

            <p className="mx-auto max-w-md text-sm leading-relaxed text-gray-600">
              {[
                seller.shop_description?.trim(),
                seller.district || 'Daloa',
                follow.followers > 0 ? `${follow.followers} abonné${follow.followers > 1 ? 's' : ''}` : null,
                `depuis ${formatDate(seller.created_at)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>

            {/* Un visiteur suit ou écrit ; seul le vendeur voit la gestion de sa boutique. */}
            <div className="mx-auto max-w-md space-y-2 pt-1">
              {user?.id !== seller.id ? (
                <>
                  <button
                    type="button"
                    onClick={handleFollow}
                    className={cn(
                      'flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold transition-all active:scale-[0.98]',
                      follow.isFollowing ? 'bg-[#FFF4E6] text-[#E65100]' : 'bg-[#FF9800] text-white'
                    )}
                  >
                    {follow.isFollowing ? <BellRing className="h-5 w-5" /> : <BellPlus className="h-5 w-5" />}
                    {follow.isFollowing ? 'Boutique suivie' : 'Suivre la boutique'}
                  </button>
                  <div className="flex gap-2">
                    {listings.length > 0 && (
                    <button
                      type="button"
                      onClick={handleContact}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-900"
                    >
                      <MessageSquare className="h-4 w-4" /> Message
                    </button>
                    )}
                    {seller.phone && (
                      <a
                        href={`https://wa.me/${formatWhatsAppPhone(seller.phone)}?text=${encodeURIComponent(
                          `Bonjour, je visite votre boutique « ${shopTitle} » sur DaloaMarket.\n${getSellerShareUrl(seller.id, seller.shop_slug)}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => userBehaviorService.trackInteraction({ type: 'contact', channel: 'whatsapp', source: 'shop' })}
                        className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-900 no-underline"
                      >
                        <WhatsAppIcon size={18} className="text-[#128C4B]" /> WhatsApp
                      </a>
                    )}
                  </div>
                  <p className="text-[13px] text-gray-500">
                    {follow.isFollowing
                      ? 'Vous serez prévenu des nouveautés de cette boutique. Touchez à nouveau pour arrêter.'
                      : 'Suivre = être prévenu des nouveautés et des promos de cette boutique.'}
                  </p>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleShareShop}
                    className="flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FF9800] text-[15px] font-bold text-white transition-all active:scale-[0.98]"
                  >
                    <Share2 className="h-4 w-4" /> Partager ma boutique
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/settings?tab=boutique')}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-900"
                  >
                    <Store className="h-4 w-4" /> Gérer ma boutique
                  </button>
                </>
              )}
            </div>

            <div className="mx-auto grid max-w-md grid-cols-3 gap-2 pt-1 text-center">
              {[
                { value: String(listings.length), label: listings.length > 1 ? 'articles' : 'article' },
                {
                  value: seller.rating && reviews.length > 0 ? seller.rating.toFixed(1).replace('.', ',') : 'Nouveau',
                  label: reviews.length > 0 ? `sur 5 · ${reviews.length} avis` : 'vendeur',
                },
                { value: codAvailable ? 'Espèces' : 'En ligne', label: codAvailable ? 'ou Mobile Money' : 'Mobile Money' },
              ].map((st) => (
                <div key={st.label} className="rounded-xl bg-gray-50 px-1 py-2.5">
                  <span className="block text-[15px] font-extrabold text-gray-900">{st.value}</span>
                  <span className="text-xs text-gray-500">{st.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── 3. MODERN SEGMENT TABS ── */}
        <div className="mt-5 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden p-1">
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setActiveTab('listings')}
              className={cn(
                'relative flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-black transition-all rounded-xl select-none',
                activeTab === 'listings' ? 'font-black' : 'text-gray-400 hover:text-gray-700'
              )}
              style={activeTab === 'listings' ? { color: themeColor, backgroundColor: `${themeColor}12` } : {}}
            >
              <Package className="w-4 h-4" />
              <span>Articles ({listings.length})</span>
              {activeTab === 'listings' && (
                <motion.div
                  layoutId="activeSellerTab"
                  className="absolute bottom-0 left-4 right-4 h-0.5 rounded-full"
                  style={{ backgroundColor: themeColor }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reviews')}
              className={cn(
                'relative flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-black transition-all rounded-xl select-none',
                activeTab === 'reviews' ? 'font-black' : 'text-gray-400 hover:text-gray-700'
              )}
              style={activeTab === 'reviews' ? { color: themeColor, backgroundColor: `${themeColor}12` } : {}}
            >
              <Star className="w-4 h-4" />
              <span>Avis clients ({reviews.length})</span>
              {activeTab === 'reviews' && (
                <motion.div
                  layoutId="activeSellerTab"
                  className="absolute bottom-0 left-4 right-4 h-0.5 rounded-full"
                  style={{ backgroundColor: themeColor }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('about')}
              className={cn(
                'relative flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-black transition-all rounded-xl select-none',
                activeTab === 'about' ? 'font-black' : 'text-gray-400 hover:text-gray-700'
              )}
              style={activeTab === 'about' ? { color: themeColor, backgroundColor: `${themeColor}12` } : {}}
            >
              <Info className="w-4 h-4" />
              <span>Garanties</span>
              {activeTab === 'about' && (
                <motion.div
                  layoutId="activeSellerTab"
                  className="absolute bottom-0 left-4 right-4 h-0.5 rounded-full"
                  style={{ backgroundColor: themeColor }}
                />
              )}
            </button>
          </div>
        </div>

        {/* ── 4. TAB CONTENT ── */}
        <div className="mt-4">
          {activeTab === 'listings' && (
            <div>
              {listings.length === 0 ? (
                <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-10 text-center space-y-2">
                  <Package className="w-12 h-12 text-gray-300 mx-auto" />
                  <h3 className="text-sm font-black text-gray-800">Aucun article actif</h3>
                  <p className="text-xs text-gray-400">
                    Ce vendeur n'a pas encore publié d'annonce en ligne.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {listingCardData.map((listing) => (
                    <ListingCard key={listing.id} listing={listing as any} />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="space-y-3">
              {reviews.length === 0 ? (
                <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-8 text-center space-y-2">
                  <Star className="w-10 h-10 text-gray-300 mx-auto" />
                  <h3 className="text-sm font-black text-gray-800">Pas encore d'avis</h3>
                  <p className="text-xs text-gray-400">
                    Les retours des acheteurs apparaîtront ici après leurs commandes.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {reviews.map((review, index) => (
                    <motion.div
                      key={review.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: index * 0.04 }}
                      className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            src={review.reviewer?.avatar_url}
                            name={review.reviewer?.full_name}
                            size="sm"
                          />
                          <div>
                            <p className="text-xs font-black text-gray-900">
                              {review.reviewer?.full_name || 'Acheteur'}
                            </p>
                            <span className="text-[10px] text-gray-400">
                              {formatDate(review.created_at)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5">
                          {renderStars(review.rating)}
                        </div>
                      </div>
                      {review.comment && (
                        <p className="text-xs text-gray-600 leading-relaxed pl-1">
                          {review.comment}
                        </p>
                      )}
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'about' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Carte Paiement à la Livraison */}
              {codAvailable ? (
                <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-3xl p-5 space-y-2 relative overflow-hidden sm:col-span-2">
                  <div className="flex items-center gap-3 text-emerald-800">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20">
                      <HandCoins className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-emerald-950 uppercase tracking-wider">
                        Paiement à la Livraison Activé
                      </h4>
                      <p className="text-[11px] font-bold text-emerald-700">
                        Ce vendeur accepte le règlement en mains propres
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-emerald-900/80 leading-relaxed pt-1">
                    Commandez sereinement et payez directement en espèces ou par Mobile Money auprès du livreur lors de la remise de votre colis à Daloa.
                  </p>
                </div>
              ) : null}

              <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 space-y-2">
                <div className="flex items-center gap-2.5 text-emerald-600">
                  <ShieldCheck className="w-5 h-5" />
                  <h4 className="text-xs font-black text-gray-900 uppercase tracking-wider">
                    Paiement Sécurisé Escrow
                  </h4>
                </div>
                <p className="text-xs text-gray-500 leading-relaxed">
                  Votre argent est conservé en toute sécurité par DaloaMarket jusqu'à ce que vous confirmiez la bonne réception de votre commande.
                </p>
              </div>

              <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 space-y-2">
                <div className="flex items-center gap-2.5 text-orange-600">
                  <Truck className="w-5 h-5" />
                  <h4 className="text-xs font-black text-gray-900 uppercase tracking-wider">
                    Livraison DaloaDelivery
                  </h4>
                </div>
                <p className="text-xs text-gray-500 leading-relaxed">
                  Livraison rapide en point relais ou directement à votre porte partout à Daloa avec suivi en temps réel.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SellerProfilePage;