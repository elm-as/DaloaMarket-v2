import React, { useEffect, useState, useCallback } from 'react';
import { useSupabase } from '../hooks/useSupabase';
import { supabase } from '../lib/supabase';
import { usePageTitle } from '../hooks/usePageTitle';
import { cn, formatShopShareText, shareWithImage } from '../lib/utils';
import { Avatar } from '../components/profile/Avatar';
import { ProBadge } from '../components/profile/ProBadge';
import { usePhase } from '../contexts/PhaseContext';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Star, Heart, Package, Store, LogOut, BarChart3,
  CreditCard, AlertTriangle, Share2, Edit3, Shield, Truck,
  ChevronRight, MessageSquare, Sparkles, ShieldCheck, Zap,
} from 'lucide-react';

import { ProfileListingsTab } from '../components/profile/ProfileListingsTab';
import { ProfileReviewsTab } from '../components/profile/ProfileReviewsTab';
import { ProfileFavoritesTab } from '../components/profile/ProfileFavoritesTab';
import { ProfileShopTab } from '../components/profile/ProfileShopTab';
import { ProfileCarouselTab } from '../components/profile/ProfileCarouselTab';
import { FeedbackForm } from '../components/profile/FeedbackForm';
import { Modal } from '../components/ui/Modal';

type TabId = 'listings' | 'reviews' | 'favorites' | 'shop' | 'carousel';

const getTabFromParam = (param: string | null): TabId => {
  if (!param) return 'listings';
  const clean = param.toLowerCase();
  if (clean === 'carousel' || clean === 'carrousel' || clean === 'affiches') return 'carousel';
  if (clean === 'shop' || clean === 'boutique' || clean === 'vitrine') return 'shop';
  if (clean === 'reviews' || clean === 'avis') return 'reviews';
  if (clean === 'favorites' || clean === 'favoris') return 'favorites';
  return 'listings';
};

const ProfilePage: React.FC = () => {
  usePageTitle('Mon profil');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, userProfile, isAdmin, signOut } = useSupabase();
  const { showMonetisation, enableBoost, enableSellerBadge } = usePhase();

  const [activeTab, setActiveTab] = useState<TabId>(() => getTabFromParam(searchParams.get('tab')));
  const [listingsFilter, setListingsFilter] = useState<'active' | 'sold'>(
    searchParams.get('filter') === 'sold' ? 'sold' : 'active'
  );
  const [profileStats, setProfileStats] = useState({ activeCount: 0, soldCount: 0, reviewCount: 0 });
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) setActiveTab(getTabFromParam(tabParam));
    const filterParam = searchParams.get('filter');
    if (filterParam === 'sold' || filterParam === 'active') setListingsFilter(filterParam);
  }, [searchParams]);

  const handleTabChange = (tabId: TabId, filter?: 'active' | 'sold') => {
    setActiveTab(tabId);
    if (filter) setListingsFilter(filter);
    setSearchParams(filter ? { tab: tabId, filter } : { tab: tabId }, { replace: true });
  };

  const currentUserId = user?.id;
  const isPro = userProfile?.pro_until ? new Date(userProfile.pro_until) > new Date() : false;

  const fetchStats = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const [activeRes, soldListingsRes, soldOrdersRes, reviewRes] = await Promise.all([
        supabase.from('listings').select('*', { count: 'exact', head: true }).eq('user_id', currentUserId).neq('status', 'deleted').neq('status', 'sold'),
        supabase.from('listings').select('*', { count: 'exact', head: true }).eq('user_id', currentUserId).eq('status', 'sold'),
        supabase.from('orders').select('*', { count: 'exact', head: true }).eq('seller_id', currentUserId).in('status', ['delivered', 'completed']),
        supabase.from('reviews').select('*', { count: 'exact', head: true }).eq('reviewed_id', currentUserId),
      ]);
      setProfileStats({
        activeCount: activeRes.count || 0,
        soldCount: Math.max(soldListingsRes.count || 0, soldOrdersRes.count || 0),
        reviewCount: reviewRes.count || 0,
      });
    } catch (err) {
      console.error('Error fetching stats:', err);
    }
  }, [currentUserId]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const handleShareShop = async () => {
    if (!currentUserId) return;
    const { title, text } = formatShopShareText({
      id: currentUserId,
      shop_name: (userProfile as any)?.shop_name,
      full_name: userProfile?.full_name,
      shop_slug: (userProfile as any)?.shop_slug || null,
      district: (userProfile as any)?.district || null,
    });
    const imageUrl = (userProfile as any)?.shop_logo_url || (userProfile as any)?.shop_banner_url || userProfile?.avatar_url || null;
    const res = await shareWithImage(title, text, imageUrl);
    if (res.copied) toast.success('Lien copié !', { duration: 4000 });
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const tabs: { id: TabId; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: 'listings', label: 'Annonces', count: profileStats.activeCount, icon: <Package className="w-4 h-4" /> },
    { id: 'reviews', label: 'Avis', count: profileStats.reviewCount, icon: <Star className="w-4 h-4" /> },
    { id: 'favorites', label: 'Favoris', icon: <Heart className="w-4 h-4" /> },
    { id: 'shop', label: 'Boutique', icon: <Store className="w-4 h-4" /> },
  ];

  const hasShopLocation = (userProfile as any)?.shop_latitude != null && (userProfile as any)?.shop_longitude != null;
  const showShopLocationWarning = profileStats.activeCount > 0 && !hasShopLocation;
  const hasPayoutSetup = (userProfile as any)?.payout_network != null && (userProfile as any)?.payout_number != null;
  const showPayoutWarning = profileStats.activeCount > 0 && !hasPayoutSetup;

  const isCodBlocked = Boolean(
    (userProfile as any)?.cod_blocked_until && new Date((userProfile as any).cod_blocked_until) > new Date()
  );
  const codScore = (userProfile as any)?.cod_reliability_score != null ? Number((userProfile as any).cod_reliability_score) : 100;
  const showCodWarningBadge = isCodBlocked || codScore < 100;

  const shortcuts: { label: string; icon: React.ReactNode; onClick: () => void }[] = [
    { label: 'Commandes', icon: <Package className="h-5 w-5" />, onClick: () => navigate('/mes-commandes') },
    { label: 'Livreurs', icon: <Truck className="h-5 w-5" />, onClick: () => navigate('/mes-livreurs') },
    { label: 'Stats', icon: <BarChart3 className="h-5 w-5" />, onClick: () => navigate('/mes-statistiques') },
    ...(enableBoost ? [{ label: 'Boosts', icon: <Zap className="h-5 w-5" />, onClick: () => navigate('/acheter-pack') }] : []),
    ...(showMonetisation ? [{ label: 'Paiements', icon: <CreditCard className="h-5 w-5" />, onClick: () => navigate('/mes-paiements') }] : []),
    { label: 'Partager', icon: <Share2 className="h-5 w-5" />, onClick: handleShareShop },
  ];


  const memberSince = (userProfile as { created_at?: string } | null)?.created_at || user?.created_at;
  const memberLabel = memberSince
    ? `membre depuis ${new Date(memberSince).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}`
    : null;
  const tiles: { label: string; sub: string; icon: React.ReactNode; onClick: () => void }[] = [
    { label: 'Commandes', sub: 'Achats et ventes', icon: <Package className="h-5 w-5" />, onClick: () => navigate('/mes-commandes') },
    { label: 'Favoris', sub: 'Gardés pour plus tard', icon: <Heart className="h-5 w-5" />, onClick: () => handleTabChange('favorites') },
    {
      label: 'Ma boutique',
      sub: `${profileStats.activeCount} annonce${profileStats.activeCount > 1 ? 's' : ''}`,
      icon: <Store className="h-5 w-5" />,
      onClick: () => {
        handleTabChange('listings', 'active');
        document.getElementById('ma-boutique')?.scrollIntoView({ behavior: 'smooth' });
      },
    },
  ];

  return (
    <div className="w-full max-w-2xl lg:max-w-5xl mx-auto pb-28 lg:px-6 lg:pb-12 bg-[#F8F9FA] min-h-screen">
      {/* Maquette Moi : en-tête clair, trois tuiles, puis le reste */}
      <div className="px-4 pt-4 lg:pt-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-gray-900">Moi</h1>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 text-sm font-semibold text-purple-700"
              >
                <Shield className="h-4 w-4" /> Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-900"
            >
              <Edit3 className="h-4 w-4" /> Paramètres
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-4 rounded-[20px] border border-gray-200 bg-white p-4">
          <div className="relative shrink-0">
            <Avatar src={userProfile?.avatar_url} name={userProfile?.full_name} size="xl" />
            {isPro && (
              <div className="absolute -bottom-1 -right-1">
                <ProBadge iconOnly size="sm" ring />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-extrabold text-gray-900">{userProfile?.full_name || 'Utilisateur'}</h2>
            <p className="truncate text-sm text-gray-500">
              {[userProfile?.district, memberLabel].filter(Boolean).join(' · ')}
            </p>
            {userProfile?.rating != null && profileStats.reviewCount > 0 && (
              <p className="mt-0.5 flex items-center gap-1 text-sm text-gray-700">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                <span className="font-semibold tabular-nums">{userProfile.rating.toFixed(1).replace('.', ',')}</span>
                <span className="text-gray-500">· {profileStats.reviewCount} avis</span>
              </p>
            )}
            {showCodWarningBadge && (
              <p className={cn('mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', isCodBlocked ? 'bg-red-50 text-red-700' : 'bg-[#FFFBEB] text-[#B45309]')}>
                <ShieldCheck className="h-3.5 w-3.5" />
                Fiabilité à la livraison : {codScore.toFixed(0)} %
              </p>
            )}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {tiles.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={t.onClick}
              className="flex min-h-[92px] flex-col items-start gap-1.5 rounded-2xl border border-gray-200 bg-white p-3 text-left hover:border-[#FFE0B2]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF4E6] text-[#E65100]">{t.icon}</span>
              <span className="text-sm font-bold text-gray-900">{t.label}</span>
              <span className="text-xs text-gray-500">{t.sub}</span>
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {shortcuts.map((sc) => (
            <button
              key={sc.label}
              type="button"
              onClick={sc.onClick}
              className="flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl bg-white px-1.5 py-2 text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"
            >
              <span className="text-[#E65100]">{sc.icon}</span>
              <span className="w-full truncate text-center text-xs font-semibold">{sc.label}</span>
            </button>
          ))}
        </div>

        {(showPayoutWarning || showShopLocationWarning) && (
          <button
            type="button"
            onClick={() => navigate(showPayoutWarning ? '/settings/payout' : '/settings?tab=boutique')}
            className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-left"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span className="min-w-0 flex-1 text-sm text-amber-900">
              {showPayoutWarning ? 'Ajoutez votre compte Mobile Money pour recevoir vos ventes.' : 'Placez votre boutique sur la carte pour calculer les frais de livraison.'}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-amber-700" />
          </button>
        )}

        {isPro ? (
          <button
            type="button"
            onClick={() => handleTabChange(activeTab === 'carousel' ? 'listings' : 'carousel')}
            className={cn(
              'mt-3 flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-all active:scale-[0.99]',
              activeTab === 'carousel'
                ? 'border-2 border-[#FF9800] bg-[#FFF4E6] text-gray-900'
                : 'border border-[#FFE0B2] bg-[#FFF4E6] text-gray-900'
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', activeTab === 'carousel' ? 'bg-orange-500 text-white' : 'bg-orange-500/15 text-orange-600')}>
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold leading-tight">
                  {"Mon affiche sur l'accueil"}
                </p>
                <p className={cn('truncate text-[11px]', 'text-gray-600')}>
                  {activeTab === 'carousel' ? 'Touchez pour revenir à vos annonces' : 'Votre bannière en haut de l’accueil'}
                </p>
              </div>
            </div>
            <ChevronRight className={cn('h-4 w-4 shrink-0 transition-transform', activeTab === 'carousel' ? 'rotate-90 text-orange-400' : 'text-orange-600')} />
          </button>
        ) : enableSellerBadge ? (
          <button
            type="button"
            onClick={() => navigate('/devenir-pro')}
            className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-[#FFE0B2] bg-[#FFF4E6] px-4 py-3 text-left text-gray-900-md shadow-orange-500/20 transition-transform active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FF9800]"><Sparkles className="h-4 w-4 text-white" /></span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight">Passer Pro</p>
                <p className="truncate text-xs text-gray-600">Badge vérifié, commission réduite, affiche sur l’accueil</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#E65100]" />
          </button>
        ) : null}
      </div>

      <h2 id="ma-boutique" className="mt-6 px-4 text-xs font-bold tracking-wide text-gray-500">MA BOUTIQUE ET MES FAVORIS</h2>
      <div className="sticky top-14 z-20 mt-1 bg-[#F8F9FA]/95 px-4 py-2.5 backdrop-blur-md lg:top-[72px]">
        <div className="grid grid-cols-4 gap-1.5">
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                aria-pressed={isSelected}
                className={cn(
                  'relative flex h-11 items-center justify-center rounded-xl px-1 text-xs sm:text-[13px] font-semibold transition-colors',
                  isSelected ? 'bg-[#FFF4E6] text-[#BF360C] ring-2 ring-[#FF9800]' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:text-gray-900'
                )}
              >
                <span className="truncate">{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span className={cn('absolute -top-1.5 -right-1 min-w-[18px] rounded-full px-1 text-center text-[10px] font-bold leading-[18px] ring-2 ring-gray-50 tabular-nums', isSelected ? 'bg-gray-900 text-white' : 'bg-[var(--color-primary)] text-white')}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-4">
        <AnimatePresence mode="wait">
          <motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="mt-2">
            {activeTab === 'listings' && (
              <ProfileListingsTab userId={currentUserId!} activeCount={profileStats.activeCount} initialFilter={listingsFilter} />
            )}
            {activeTab === 'reviews' && <ProfileReviewsTab userId={currentUserId!} />}
            {activeTab === 'favorites' && <ProfileFavoritesTab userId={currentUserId!} />}
            {activeTab === 'shop' && <ProfileShopTab userProfile={userProfile} />}
            {activeTab === 'carousel' && <ProfileCarouselTab user={user} userProfile={userProfile} />}
          </motion.div>
        </AnimatePresence>

        {/* Même menu que l'app (Moi) : au quotidien, puis l'aide */}
        {[
          {
            title: 'AU QUOTIDIEN',
            rows: [
              { label: 'Envoyer un colis', value: 'Express', to: '/express' },
              { label: 'Mon quartier', value: userProfile?.district || 'À choisir', to: '/settings' },
              { label: 'Paramètres', to: '/settings' },
              { label: 'Devenir livreur', value: 'DaloaDelivery', href: 'https://delivery.daloamarket.com/devenir-livreur' },
            ],
          },
          {
            title: 'AIDE',
            rows: [
              { label: 'Aide et support', to: '/help' },
              { label: 'Questions fréquentes', to: '/faq' },
              { label: 'Paiement protégé et litiges', to: '/how-it-works' },
              { label: 'À propos', to: '/about' },
              { label: "Conditions d'utilisation", to: '/terms' },
            ],
          },
        ].map((g) => (
          <div key={g.title} className="mt-6">
            <p className="mb-1.5 px-1 text-xs font-bold tracking-wide text-gray-500">{g.title}</p>
            <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
              {g.rows.map((r: { label: string; value?: string; to?: string; href?: string }) => (
                <button
                  key={r.label}
                  type="button"
                  onClick={() => (r.href ? window.open(r.href, '_blank', 'noopener') : navigate(r.to!))}
                  className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left hover:bg-gray-50"
                >
                  <span className="flex-1 text-[15px] text-gray-900">{r.label}</span>
                  {r.value && <span className="text-sm text-gray-500">{r.value}</span>}
                  <ChevronRight className="h-4 w-4 text-gray-400" />
                </button>
              ))}
            </div>
          </div>
        ))}

        <div className="mt-8 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setIsFeedbackModalOpen(true)} className="flex items-center justify-center gap-2 rounded-2xl bg-white px-3 py-3 text-sm font-medium text-gray-700 ring-1 ring-gray-100 hover:bg-gray-50">
            <MessageSquare className="h-4 w-4 text-[var(--color-primary)]" /> Donner mon avis
          </button>
          <button type="button" onClick={handleSignOut} className="flex items-center justify-center gap-2 rounded-2xl bg-white px-3 py-3 text-sm font-medium text-red-600 ring-1 ring-gray-100 hover:bg-red-50">
            <LogOut className="h-4 w-4" /> Se déconnecter
          </button>
        </div>
      </div>

      <Modal isOpen={isFeedbackModalOpen} onClose={() => setIsFeedbackModalOpen(false)} title="Votre avis compte !" size="lg">
        <FeedbackForm userId={currentUserId!} onSuccess={() => setIsFeedbackModalOpen(false)} onCancel={() => setIsFeedbackModalOpen(false)} />
      </Modal>
    </div>
  );
};

export default ProfilePage;
