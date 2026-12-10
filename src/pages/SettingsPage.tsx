import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, User, Store, ChevronRight, LogOut } from 'lucide-react';
import { useSupabase } from '../hooks/useSupabase';
import { useNotificationPrefs, type NotificationPrefKey } from '../hooks/useNotificationPrefs';

import { usePageTitle } from '../hooks/usePageTitle';
import { cn } from '../lib/utils';
import { AccountTab } from '../components/settings/AccountTab';
import { ShopTab } from '../components/settings/ShopTab';

type TabId = 'compte' | 'boutique';

const getSettingsTabFromParam = (param: string | null): TabId => {
  if (!param) return 'compte';
  const clean = param.toLowerCase();
  if (clean === 'boutique' || clean === 'shop' || clean === 'vitrine' || clean === 'magasin') return 'boutique';
  return 'compte';
};

// Maquette Réglages, bloc « Être prévenu ».
const NOTIF_ROWS: { key: NotificationPrefKey; label: string; sub: string }[] = [
  { key: 'order_updates', label: 'Ma commande avance', sub: 'Vendeur, livreur, livraison' },
  { key: 'price_drops', label: 'Baisses de prix', sub: 'Sur mes favoris' },
  { key: 'weekly_deals', label: 'Bons plans', sub: 'Promos et nouveautés de DaloaMarket' },
];

const SettingsPage: React.FC = () => {
  usePageTitle('Paramètres');
  const navigate = useNavigate();
  const { signOut } = useSupabase();
  const { prefs, loaded: notifLoaded, toggle: toggleNotif } = useNotificationPrefs();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<TabId>(() => getSettingsTabFromParam(searchParams.get('tab')));

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) {
      setActiveTab(getSettingsTabFromParam(tabParam));
    }
  }, [searchParams]);

  const handleTabChange = (tabId: TabId) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'compte', label: 'Mon compte', icon: <User className="w-4 h-4" /> },
    { id: 'boutique', label: 'Ma boutique', icon: <Store className="w-4 h-4" /> },
  ];

  const row = 'flex min-h-[52px] w-full items-center gap-3 px-4 text-left hover:bg-gray-50';

  return (
    <div className="w-full max-w-2xl lg:max-w-4xl mx-auto pb-32 bg-[#F8F9FA] min-h-screen">
      {/* Maquette Réglages : titre simple, onglets clairs, puis sécurité et infos */}
      <div className="flex items-center gap-2 px-4 pt-4">
        <button
          onClick={() => navigate(-1)}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 lg:hidden"
          aria-label="Retour"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-2xl font-extrabold text-gray-900">Réglages</h1>
      </div>

      <section className="px-4 pt-4">
        <p className="mb-2 px-1 text-xs font-bold tracking-wide text-gray-500">ÊTRE PRÉVENU</p>
        <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
          {NOTIF_ROWS.map((r) => {
            const on = prefs[r.key];
            return (
              <button
                key={r.key}
                type="button"
                role="switch"
                aria-checked={on}
                disabled={!notifLoaded}
                onClick={() => toggleNotif(r.key)}
                className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-gray-50 disabled:opacity-60"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] text-gray-900">{r.label}</span>
                  <span className="block text-[13px] text-gray-500">{r.sub}</span>
                </span>
                <span className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', on ? 'bg-[#FF9800]' : 'bg-gray-300')}>
                  <span className={cn('absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow transition-all', on ? 'left-[23px]' : 'left-[3px]')} />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="px-4 pb-2 pt-3">
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-gray-100 p-1" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={cn(
                'flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold',
                activeTab === tab.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Tab content ── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
          className="px-4 space-y-5 pt-2"
        >
          {activeTab === 'compte' && <AccountTab />}
          {activeTab === 'boutique' && <ShopTab />}
        </motion.div>
      </AnimatePresence>

      <div className="space-y-5 px-4 pt-6">
        <section>
          <p className="mb-2 px-1 text-xs font-bold tracking-wide text-gray-500">SÉCURITÉ ET INFOS</p>
          <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <button type="button" onClick={() => navigate('/auth/update-password')} className={row}>
              <span className="flex-1 text-[15px] text-gray-900">Mot de passe</span>
              <ChevronRight className="h-4 w-4 text-gray-400" />
            </button>
            <button type="button" onClick={() => navigate('/terms')} className={row}>
              <span className="flex-1 text-[15px] text-gray-900">Conditions et confidentialité</span>
              <ChevronRight className="h-4 w-4 text-gray-400" />
            </button>
            <button type="button" onClick={() => navigate('/supprimer-mon-compte')} className={row}>
              <span className="flex-1 text-[15px] text-red-700">Supprimer mon compte</span>
              <ChevronRight className="h-4 w-4 text-gray-400" />
            </button>
          </div>
        </section>

        <button
          type="button"
          onClick={async () => {
            await signOut();
            navigate('/');
          }}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white text-[15px] font-semibold text-red-700"
        >
          <LogOut className="h-4 w-4" /> Se déconnecter
        </button>
        <p className="text-center text-xs text-gray-500">Version {__APP_BUILD_ID__}</p>
      </div>
    </div>
  );
};

export default SettingsPage;
