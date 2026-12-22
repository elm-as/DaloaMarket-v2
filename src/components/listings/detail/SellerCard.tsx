import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Star, MessageCircle, ChevronRight } from 'lucide-react';
import { formatDate, getSellerPath, getListingShareUrl, formatWhatsAppPhone } from '../../../lib/utils';
import Avatar from '../../profile/Avatar';
import ProBadge from '../../profile/ProBadge';
import WhatsAppIcon from '../../ui/WhatsAppIcon';
import type { ListingFull } from '../../../types/listing';
import { userBehaviorService } from '../../../services/userBehaviorService';

interface SellerCardProps {
  listing: ListingFull;
  isPro: boolean;
  currentUserId?: string;
  avgRating: number;
  reviewCount: number;
}

const SellerCard: React.FC<SellerCardProps> = ({ listing, isPro, currentUserId, avgRating, reviewCount }) => {
  const navigate = useNavigate();
  const memberSince = listing.users?.created_at ? formatDate(listing.users.created_at) : '';
  const isOwnListing = listing.user_id === currentUserId;
  // Même nom et même note que dans l'application ; pas de note inventée sans avis.
  const shopName = listing.users?.shop_name || listing.users?.full_name || 'Vendeur';
  const reviews = listing.users?.review_count || reviewCount;
  const rating = Number(listing.users?.rating || avgRating || 0);
  const sellerPath = getSellerPath(listing.user_id, (listing.users as any)?.shop_slug);

  const trackContact = (channel: 'whatsapp' | 'message') =>
    userBehaviorService.trackInteraction({
      type: 'contact',
      listingId: listing.id,
      category: listing.category,
      price: listing.price,
      district: listing.district,
      channel,
      source: 'listing',
    });

  return (
    <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
      <Link to={sellerPath} className="flex items-center gap-3.5 no-underline group">
        <div className="relative flex-shrink-0">
          <Avatar
            src={listing.users?.shop_logo_url || listing.users?.avatar_url}
            name={shopName}
            size="lg"
            className=""
          />
          {isPro && (
            <ProBadge iconOnly size="sm" className="absolute -bottom-1 -right-1" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[15px] font-bold text-gray-900 truncate group-hover:text-[#E65100] transition-colors">
              {shopName}
            </span>
            {isPro && <ProBadge size="xs" className="flex-shrink-0" />}
          </div>
          {reviews > 0 && rating > 0 ? (
            <p className="mt-0.5 flex items-center gap-1 text-[13px] text-gray-600">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <b className="text-gray-900">{rating.toFixed(1).replace('.', ',')}</b> ({reviews} avis)
            </p>
          ) : (
            <p className="mt-0.5 text-[13px] text-gray-600">Nouveau vendeur</p>
          )}
          <p className="text-xs text-gray-500 mt-0.5">Membre depuis {memberSince || 'récemment'}</p>
        </div>

        <div className="w-8 h-8 flex items-center justify-center text-gray-400 group-hover:text-[#E65100] transition-colors">
          <ChevronRight className="w-4 h-4" />
        </div>
      </Link>

      <div className="flex items-center gap-2">
        {!isOwnListing && (
          <button
            type="button"
            className="flex-1 h-11 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-900 font-semibold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
            onClick={() => {
              if (!currentUserId) {
                navigate('/login', { state: { from: `/listings/${listing.id}` } });
                return;
              }
              trackContact('message');
              navigate(`/messages/${listing.id}/${listing.user_id}`);
            }}
          >
            <MessageCircle className="h-4 w-4 text-gray-700" />
            <span>Message</span>
          </button>
        )}

        {!isOwnListing && listing.users?.phone && (
          <a
            href={`https://wa.me/${formatWhatsAppPhone(listing.users.phone)}?text=${encodeURIComponent(
              `Bonjour, je suis intéressé(e) par votre article "${listing.title}" sur DaloaMarket.\n${getListingShareUrl(listing.id)}`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackContact('whatsapp')}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-900 hover:bg-gray-50 active:scale-[0.98] transition-all"
          >
            <WhatsAppIcon size={18} className="shrink-0 text-[#128C4B]" />
            <span>WhatsApp</span>
          </a>
        )}
      </div>
    </div>
  );
};

export default SellerCard;
