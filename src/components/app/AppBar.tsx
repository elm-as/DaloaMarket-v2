import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, MessageSquare, Plus, ShoppingCart, Package, Shield, MapPin, Store, ChevronDown } from 'lucide-react';
import { useSupabase } from '../../hooks/useSupabase';
import { useMessageRead } from '../../contexts/MessageReadContext';
import { useOrderCount } from '../../contexts/OrderCountContext';
import { useCart } from '../../contexts/CartContext';
import { useDistrict } from '../../lib/district';
import { DistrictSheet } from '../home/DistrictSheet';
import Avatar from '../profile/Avatar';
import FestiveLogoAccent from './FestiveLogoAccent';
import FestiveGarland from './FestiveGarland';

const Badge: React.FC<{ n: number; tone?: 'orange' | 'red' }> = ({ n, tone = 'orange' }) =>
  n > 0 ? (
    <span
      className={`absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${tone === 'red' ? 'bg-[#DC2626]' : 'bg-[#FF9800]'}`}
    >
      {n > 9 ? '9+' : n}
    </span>
  ) : null;

const iconBtn = 'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-900 transition-colors';

/**
 * En-tête (maquettes Accueil et Web) :
 * - téléphone : « Livré à » + commandes + panier, puis la recherche ;
 * - ordinateur : logo, recherche, quartier, Vendre, messages, commandes, panier, compte.
 */
const AppBar: React.FC = () => {
  const location = useLocation();
  const { user, userProfile, isAdmin } = useSupabase();
  const { unreadCount, refreshUnread } = useMessageRead();
  const { activeOrderCount, refreshOrderCount } = useOrderCount();
  const { itemCount } = useCart();
  const district = useDistrict();
  const [districtOpen, setDistrictOpen] = useState(false);
  const navigate = useNavigate();
  // Compte avec un quartier enregistré : on le change dans les réglages (c'est lui qui fait foi).
  const changeDistrict = () =>
    (userProfile as { district?: string | null } | null)?.district ? navigate('/settings?tab=boutique') : setDistrictOpen(true);

  useEffect(() => {
    refreshUnread();
    refreshOrderCount();
  }, [refreshUnread, refreshOrderCount]);

  const isChatPage = /^\/messages\/[^/]+\/[^/]+/.test(location.pathname);
  const isCreateListing = location.pathname === '/create-listing';
  const isListingDetail = /^\/(listings|l)\/[^/]+/.test(location.pathname);
  const isSearchPage = location.pathname === '/search';
  const isHome = location.pathname === '/';
  const hideOnMobile = location.pathname === '/express' || isChatPage || isCreateListing || isListingDetail || isSearchPage;
  const where = district ? `${district}, Daloa` : 'Daloa';
  const active = (path: string) => (location.pathname === path ? 'bg-[#FFF4E6] text-[#E65100]' : 'bg-gray-100 hover:bg-gray-200');

  const ordersLink = user && (
    <Link
      to="/mes-commandes"
      className={`${iconBtn} ${active('/mes-commandes')}`}
      aria-label={activeOrderCount > 0 ? `Mes commandes, ${activeOrderCount} en cours` : 'Mes commandes'}
      title="Mes commandes"
    >
      <Package className="h-5 w-5" />
      <Badge n={activeOrderCount} />
    </Link>
  );
  const cartLink = (
    <Link
      to="/panier"
      className={`${iconBtn} ${active('/panier')}`}
      aria-label={`Panier, ${itemCount} article${itemCount > 1 ? 's' : ''}`}
      title="Panier"
    >
      <ShoppingCart className="h-5 w-5" />
      <Badge n={itemCount} />
    </Link>
  );
  const adminLink = user && isAdmin && (
    <Link
      to="/admin"
      className={`${iconBtn} border border-purple-200 bg-purple-50 text-purple-700`}
      aria-label="Console Administration"
      title="Admin"
    >
      <Shield className="h-5 w-5" />
    </Link>
  );

  return (
    <header className={`sticky top-0 z-50 ${hideOnMobile ? 'hidden lg:block' : 'block'}`} style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      {isHome && <FestiveGarland />}
      {/* TÉLÉPHONE */}
      <div className="border-b border-gray-100 bg-[#F8F9FA]/95 px-3 pb-2.5 pt-2 backdrop-blur lg:hidden">
        <div className="flex items-center gap-1.5">
          {isHome ? (
            <button
              type="button"
              onClick={changeDistrict}
              className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl px-1 text-left"
              aria-label={`Livré à ${where}, changer de quartier`}
            >
              <MapPin className="h-[18px] w-[18px] shrink-0 text-[#E65100]" />
              <span className="min-w-0">
                <span className="block text-[11px] leading-tight text-gray-500">Livré à</span>
                <span className="flex items-center gap-1 truncate text-[15px] font-bold leading-tight text-gray-900">
                  {where}
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-gray-500" />
                </span>
              </span>
            </button>
          ) : (
            <Link to="/" className="flex min-h-[44px] flex-1 items-center gap-2" aria-label="Accueil">
              <span className="relative flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#FF9800]">
                <Store className="h-5 w-5 text-white" />
                <FestiveLogoAccent />
              </span>
              <span className="text-[17px] font-extrabold text-gray-900">DaloaMarket</span>
            </Link>
          )}
          {ordersLink}
          {cartLink}
          {adminLink}
          {!user && (
            <Link
              to="/login"
              state={{ from: location.pathname + location.search }}
              className="flex h-11 shrink-0 items-center rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-900"
            >
              Se connecter
            </Link>
          )}
        </div>
        {isHome && (
          <Link
            to="/search"
            className="mt-2 flex h-12 items-center gap-2.5 rounded-2xl border border-gray-200 bg-white px-4 text-[15px] text-gray-500"
            aria-label="Chercher un article ou une boutique"
          >
            <Search className="h-5 w-5" />
            <span className="truncate">Chercher un article, une boutique</span>
          </Link>
        )}
      </div>

      {/* ORDINATEUR */}
      <div className="hidden border-b border-gray-200 bg-white lg:block">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center gap-5 px-8">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 text-xl font-extrabold text-gray-900" aria-label="Accueil DaloaMarket">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#FF9800]">
              <Store className="h-5 w-5 text-white" />
              <FestiveLogoAccent />
            </span>
            DaloaMarket
          </Link>

          {/* Sur Explorer, la page a déjà son champ de recherche. */}
          {!isSearchPage && (
            <Link
              to="/search"
              className="flex h-11 max-w-[520px] flex-1 items-center gap-2.5 rounded-xl bg-gray-100 px-3.5 text-[15px] text-gray-500 hover:bg-gray-200/70"
            >
              <Search className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">Chercher un article, une boutique</span>
            </Link>
          )}

          <button
            type="button"
            onClick={changeDistrict}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 hover:bg-gray-50"
            aria-label={`Livré à ${where}, changer de quartier`}
          >
            <MapPin className="h-4 w-4 text-[#E65100]" />
            {district || 'Mon quartier'}
          </button>

          <span className="flex-1" />

          <Link
            to="/create-listing"
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#FF9800] px-4 text-sm font-bold text-white hover:bg-[#F57C00]"
          >
            <Plus className="h-[18px] w-[18px]" />
            Vendre
          </Link>
          {user && (
            <Link to="/messages" className={`${iconBtn} ${active('/messages')}`} aria-label={unreadCount > 0 ? `Messages, ${unreadCount} non lus` : 'Messages'} title="Messages">
              <MessageSquare className="h-5 w-5" />
              <Badge n={unreadCount} tone="red" />
            </Link>
          )}
          {ordersLink}
          {cartLink}
          {adminLink}
          {user ? (
            <Link
              to="/profile"
              className={`flex h-11 shrink-0 items-center gap-2 rounded-xl px-2 ${location.pathname === '/profile' ? 'bg-[#FFF4E6]' : 'hover:bg-gray-100'}`}
              aria-label="Moi"
              title="Moi"
            >
              <Avatar src={userProfile?.avatar_url} name={userProfile?.full_name || user.email} size="sm" />
              <span className="hidden max-w-[96px] truncate text-sm font-semibold text-gray-900 xl:inline">
                {userProfile?.full_name?.split(' ')[0] || 'Moi'}
              </span>
            </Link>
          ) : (
            <Link
              to="/login"
              state={{ from: location.pathname + location.search }}
              className="flex h-11 shrink-0 items-center rounded-xl border border-gray-200 px-3.5 text-sm font-semibold text-gray-900 hover:bg-gray-50"
            >
              Se connecter
            </Link>
          )}
        </div>
      </div>

      <DistrictSheet open={districtOpen} onClose={() => setDistrictOpen(false)} />
    </header>
  );
};

export default AppBar;
