import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, BellRing, Bike, CheckCircle2, Info, MessageCircle, PackageCheck, Store, Tag } from 'lucide-react';
import { useSupabase } from '../hooks/useSupabase';
import { usePageTitle } from '../hooks/usePageTitle';
import { useNotifications, type UserNotification, type UserNotificationKind } from '../hooks/useNotifications';
import { cn } from '../lib/utils';

// Même icône et même couleur par type que dans l'app.
const KIND_STYLE: Record<UserNotificationKind, { Icon: React.ElementType; bg: string; fg: string }> = {
  order: { Icon: Bike, bg: '#FFF4E6', fg: '#E65100' },
  order_ok: { Icon: CheckCircle2, bg: '#ECFDF5', fg: '#047857' },
  message: { Icon: MessageCircle, bg: '#E5F0FF', fg: '#0066CC' },
  price_drop: { Icon: Tag, bg: '#E5F0FF', fg: '#0066CC' },
  shop_listing: { Icon: Store, bg: '#FFF4E6', fg: '#E65100' },
  search_alert: { Icon: BellRing, bg: '#FFF4E6', fg: '#E65100' },
  restock: { Icon: PackageCheck, bg: '#ECFDF5', fg: '#047857' },
  system: { Icon: Info, bg: '#F3F4F6', fg: '#374151' },
};

function dayGroup(iso: string): string {
  const d = new Date(iso).getTime();
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (d >= startToday) return "AUJOURD'HUI";
  if (d >= startToday - 86_400_000) return 'HIER';
  if (d >= startToday - 6 * 86_400_000) return 'CETTE SEMAINE';
  return 'PLUS ANCIEN';
}

function when(iso: string): string {
  const d = new Date(iso);
  const group = dayGroup(iso);
  if (group === "AUJOURD'HUI" || group === 'HIER') return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
  if (group === 'CETTE SEMAINE') return ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'][d.getDay()];
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

const NotificationsPage: React.FC = () => {
  usePageTitle('Notifications');
  const navigate = useNavigate();
  const { user } = useSupabase();
  const { items, loading, unread, markRead } = useNotifications(user?.id);

  const groups = useMemo(() => {
    const out: { title: string; items: UserNotification[] }[] = [];
    for (const n of items) {
      const g = dayGroup(n.created_at);
      const last = out[out.length - 1];
      if (last && last.title === g) last.items.push(n);
      else out.push({ title: g, items: [n] });
    }
    return out;
  }, [items]);

  const open = (n: UserNotification) => {
    if (!n.read_at) markRead([n.id]);
    const d = n.data || {};
    if (d.order_id) return navigate(`/suivi/${d.order_id}`);
    if (n.kind === 'message' && d.partner_id) {
      return navigate(d.listing_id ? `/messages/${d.listing_id}/${d.partner_id}` : `/messages/${d.partner_id}`);
    }
    if (d.listing_id) return navigate(`/listings/${d.listing_id}`);
    if (n.url && n.url.startsWith('/')) navigate(n.url);
  };

  const empty = (title: string, text: string, action: React.ReactNode) => (
    <div className="mx-auto mt-10 max-w-sm px-6 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF4E6] text-[#E65100]">
        <Bell className="h-7 w-7" />
      </span>
      <h2 className="mt-4 text-lg font-extrabold text-gray-900">{title}</h2>
      <p className="mt-1 text-sm text-gray-600">{text}</p>
      <div className="mt-5">{action}</div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FA] pb-28 lg:pb-12">
      <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 pt-4">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          aria-label="Retour"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 lg:hidden"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="flex-1 text-2xl font-extrabold text-gray-900">Notifications</h1>
        {unread > 0 && (
          <button type="button" onClick={() => markRead()} className="h-11 rounded-xl px-3 text-sm font-semibold text-[#E65100] hover:bg-[#FFF4E6]">
            Tout lire
          </button>
        )}
      </div>

      {!user ? (
        empty(
          'Vos alertes arrivent ici',
          'Connectez-vous pour suivre vos commandes, vos messages et les baisses de prix de vos favoris.',
          <Link to="/login" state={{ from: '/notifications' }} className="inline-flex h-[54px] items-center rounded-2xl bg-[#FF9800] px-6 text-base font-bold text-white">
            Se connecter
          </Link>
        )
      ) : loading ? (
        <div className="mx-auto mt-4 max-w-2xl space-y-2.5 px-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-gray-200/70" />
          ))}
        </div>
      ) : items.length === 0 ? (
        empty(
          "Rien de neuf pour l'instant",
          "Vos commandes, vos messages, les baisses de prix de vos favoris et les boutiques que vous suivez s'afficheront ici.",
          <Link to="/search" className="inline-flex h-[54px] items-center rounded-2xl bg-[#FF9800] px-6 text-base font-bold text-white">
            Explorer les annonces
          </Link>
        )
      ) : (
        <div className="mx-auto max-w-2xl px-4">
          {groups.map((g) => (
            <section key={g.title} className="mt-4">
              <p className="mb-2 px-1 text-xs font-bold tracking-wide text-gray-500">{g.title}</p>
              <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
                {g.items.map((n) => {
                  const k = KIND_STYLE[n.kind] ?? KIND_STYLE.system;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => open(n)}
                      className="flex min-h-[64px] w-full items-center gap-3 px-3.5 py-3 text-left hover:bg-gray-50"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: k.bg, color: k.fg }}>
                        <k.Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn('line-clamp-2 text-[15px] text-gray-900', n.read_at ? 'font-medium' : 'font-bold')}>{n.title}</span>
                        <span className="block truncate text-[13px] text-gray-500">
                          {when(n.created_at)}
                          {n.body ? ` · ${n.body}` : ''}
                        </span>
                      </span>
                      {!n.read_at && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#FF9800]" aria-label="Non lue" />}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

export default NotificationsPage;
