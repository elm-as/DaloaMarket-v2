import React from 'react';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import Avatar from '../profile/Avatar';

interface ConversationItemProps {
  conversation: {
    other_user: {
      id: string;
      full_name: string;
      avatar: string | null;
    };
    last_message: string;
    last_message_time: string;
    unread_count: number;
    listing_title: string;
    listing_id: string;
  };
}

const ConversationItem: React.FC<ConversationItemProps> = ({ conversation }) => {
  const { other_user, last_message, last_message_time, unread_count, listing_title, listing_id } =
    conversation;

  const timeAgo = formatDistanceToNow(new Date(last_message_time), {
    addSuffix: true,
    locale: fr,
  });

  const isSupport = listing_id === 'support' || !listing_id;
  const targetUrl = isSupport ? `/messages/support/${other_user.id}` : `/messages/${listing_id}/${other_user.id}`;

  // Maquette Messages : nom et heure, l'article en petit, puis le dernier message.
  return (
    <Link to={targetUrl} className="flex min-h-[72px] items-center gap-3 px-4 py-3 hover:bg-gray-50">
      <div className="flex-shrink-0">
        <Avatar src={other_user.avatar} name={other_user.full_name} size="md" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className={`truncate text-[15px] text-gray-900 ${unread_count > 0 ? 'font-bold' : 'font-semibold'}`}>
            {other_user.full_name}
          </h3>
          <span className={`flex-shrink-0 text-xs ${unread_count > 0 ? 'font-semibold text-[#E65100]' : 'text-gray-500'}`}>{timeAgo}</span>
        </div>
        <p className="truncate text-xs text-gray-500">{listing_title}</p>
        <div className="flex items-center gap-2">
          <p className={`min-w-0 flex-1 truncate text-[13px] ${unread_count > 0 ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>
            {last_message}
          </p>
          {unread_count > 0 && (
            <span className="flex h-5 min-w-[20px] flex-shrink-0 items-center justify-center rounded-full bg-[#FF9800] px-1.5 text-[11px] font-bold text-white">
              {unread_count > 99 ? '99+' : unread_count}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
};

export { ConversationItem };
export default ConversationItem;
