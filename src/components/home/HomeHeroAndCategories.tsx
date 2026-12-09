import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  BookOpen,
  Car,
  ChevronRight,
  Dumbbell,
  Home,
  Monitor,
  Plus,
  Search,
  Shirt,
  Sparkles,
  Tag,
  UtensilsCrossed,
  Zap,
  Send,
} from 'lucide-react';
import { CATEGORIES, cn } from '../../lib/utils';
import { Button } from '../ui/Button';

export const CATEGORY_STYLE: Record<string, { icon: React.ReactNode; bg: string; border: string }> = {
  fashion: { icon: <Shirt className="h-[18px] w-[18px]" />, bg: 'bg-pink-50 text-pink-600', border: 'border-pink-200' },
  electronics: { icon: <Monitor className="h-[18px] w-[18px]" />, bg: 'bg-blue-50 text-blue-600', border: 'border-blue-200' },
  home: { icon: <Home className="h-[18px] w-[18px]" />, bg: 'bg-amber-50 text-amber-600', border: 'border-amber-200' },
  vehicles: { icon: <Car className="h-[18px] w-[18px]" />, bg: 'bg-red-50 text-red-600', border: 'border-red-200' },
  beauty: { icon: <Sparkles className="h-[18px] w-[18px]" />, bg: 'bg-fuchsia-50 text-fuchsia-600', border: 'border-fuchsia-200' },
  sports: { icon: <Dumbbell className="h-[18px] w-[18px]" />, bg: 'bg-emerald-50 text-emerald-600', border: 'border-emerald-200' },
  books: { icon: <BookOpen className="h-[18px] w-[18px]" />, bg: 'bg-cyan-50 text-cyan-600', border: 'border-cyan-200' },
  food: { icon: <UtensilsCrossed className="h-[18px] w-[18px]" />, bg: 'bg-orange-50 text-orange-600', border: 'border-orange-200' },
};

interface HomeLocationWarningProps {
  show: boolean;
  onConfigure: () => void;
}

export const HomeLocationWarning: React.FC<HomeLocationWarningProps> = ({ show, onConfigure }) => (
  <>
    {show && (
      <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-orange-100 bg-white px-4 py-3 shadow-sm shadow-orange-100/60">
        <div className="flex min-w-0 items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-orange-500" />
          <div className="min-w-0">
            <h4 className="text-left text-sm font-bold text-gray-900">Emplacement boutique manquant</h4>
            <p className="mt-0.5 text-left text-xs text-gray-600">
              Configurez votre localisation pour calculer les distances et les frais de livraison.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          color="primary"
          variant="filled"
          onClick={onConfigure}
          className="flex-shrink-0 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 text-xs font-extrabold"
        >
          Configurer
        </Button>
      </div>
    )}
  </>
);

export const HomeSearchBar: React.FC = () => (
  <section className="px-4 pt-3 pb-1">
    <div className="mx-auto max-w-2xl lg:max-w-5xl">
      <Link
        to="/search"
        className="flex h-11 flex-1 items-center gap-2.5 rounded-2xl bg-white px-3.5 text-left shadow-sm transition-all active:scale-[0.99] border border-orange-100/60 group"
        aria-label="Rechercher une annonce"
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-orange-50 text-orange-600 flex-shrink-0">
          <Search className="h-[18px] w-[18px]" />
        </div>
        <span className="flex-1 truncate text-xs sm:text-sm font-semibold text-gray-400">
          Rechercher un produit, un quartier...
        </span>
        <ArrowRight className="h-4 w-4 text-orange-600 shrink-0" />
      </Link>
    </div>
  </section>
);

interface HomeCategoryStripProps {
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}

const SHORT_LABEL: Record<string, string> = {
  fashion: 'Mode',
  electronics: 'Électronique',
  home: 'Maison',
  vehicles: 'Véhicules',
  beauty: 'Beauté',
  sports: 'Sports',
  books: 'Livres',
  food: 'Alimentation',
  digital: 'Numérique',
};

const chip =
  'flex h-[52px] shrink-0 items-center gap-2.5 rounded-[14px] border px-3.5 text-sm font-semibold transition-colors active:scale-[0.98] whitespace-nowrap';
const chipOff = 'border-gray-200 bg-white text-gray-900 hover:border-[#FFE0B2]';
const chipOn = 'border-[#FF9800] bg-[#FFF4E6] text-[#BF360C]';

/** Catégories (maquettes Accueil et Web) : défilement sur téléphone, grille sur ordinateur, plus « Envoyer un colis ». */
export const HomeCategoryStrip: React.FC<HomeCategoryStripProps> = ({
  selectedCategory,
  onSelectCategory,
}) => (
  <section className="pt-3 pb-1">
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] lg:gap-2.5 lg:overflow-visible lg:px-0">
      <button
        type="button"
        onClick={() => onSelectCategory('all')}
        aria-pressed={selectedCategory === 'all'}
        className={cn(chip, selectedCategory === 'all' ? chipOn : chipOff)}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gray-100 text-gray-700">
          <Search className="h-[18px] w-[18px]" />
        </span>
        Tout
      </button>

      {CATEGORIES.map((cat) => {
        const isSelected = selectedCategory === cat.id;
        const style = CATEGORY_STYLE[cat.id] || { icon: <Tag className="h-[18px] w-[18px]" />, bg: 'bg-orange-50 text-primary', border: 'border-orange-100' };
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.id)}
            aria-pressed={isSelected}
            title={cat.label}
            className={cn(chip, isSelected ? chipOn : chipOff)}
          >
            <span className={cn('flex h-8 w-8 items-center justify-center rounded-[10px]', style.bg)}>{style.icon}</span>
            {SHORT_LABEL[cat.id] || cat.label}
          </button>
        );
      })}

      <Link to="/express" className={cn(chip, chipOff, 'no-underline')}>
        <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#E5F0FF] text-[#0066CC]">
          <Send className="h-[18px] w-[18px]" />
        </span>
        Envoyer un colis
      </Link>
    </div>
  </section>
);

export const HomeBottomBanners: React.FC = () => (
  <>
    <section className="px-4 pb-6">
      <div className="max-w-[1376px] mx-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <Link
          to="/express"
          className="flex items-center justify-between gap-2.5 px-4 py-3 bg-gradient-to-r from-orange-500 to-amber-600 text-white rounded-2xl shadow-xs no-underline active:scale-[0.99] hover:opacity-95 transition-all group"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white/20 text-white flex items-center justify-center flex-shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <p className="text-xs font-extrabold text-white truncate">
              Coursier Express · <span className="text-amber-100 font-semibold">Colis & Plis dès 500 F</span>
            </p>
          </div>
          <ChevronRight className="h-4 w-4 text-white flex-shrink-0 group-hover:translate-x-0.5 transition-transform" />
        </Link>

        <a
          href="https://delivery.daloamarket.com/annuaire"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between gap-2.5 px-4 py-3 bg-white rounded-2xl shadow-xs border border-orange-100/80 no-underline active:scale-[0.99] hover:bg-orange-50/50 transition-all group"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-orange-50 text-primary flex items-center justify-center flex-shrink-0">
              <Bike className="w-4 h-4" />
            </div>
            <p className="text-xs font-medium text-gray-700 truncate">
              Annuaire des coursiers · <span className="text-primary font-black">DaloaDelivery</span>
            </p>
          </div>
          <ChevronRight className="h-4 w-4 text-primary flex-shrink-0 group-hover:translate-x-0.5 transition-transform" />
        </a>
      </div>
    </section>

    <section className="px-4 pb-12">
      <div className="max-w-[1376px] mx-auto">
        <div className="rounded-3xl bg-gradient-to-br from-primary via-orange-600 to-amber-600 p-6 sm:p-8 text-center text-white shadow-xl shadow-orange-500/20">
          <h2 className="text-lg sm:text-2xl font-black mb-2 tracking-tight">
            Vous avez un article à vendre ?
          </h2>
          <p className="text-xs sm:text-sm text-orange-100 max-w-md mx-auto mb-5 font-medium leading-relaxed">
            Publiez gratuitement en moins de 2 minutes et trouvez des acheteurs dans toute la ville de Daloa.
          </p>
          <Link
            to="/create-listing"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-white px-6 text-xs font-black text-primary shadow-lg hover:bg-orange-50 active:scale-95 transition-all"
          >
            <Plus className="h-4 w-4 stroke-[3]" />
            <span>Déposer une annonce gratuite</span>
          </Link>
        </div>
      </div>
    </section>
  </>
);
