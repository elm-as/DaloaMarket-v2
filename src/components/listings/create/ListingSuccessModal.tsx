import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CheckCircle, Zap, Share2, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '../../ui/Button';
import { BOOST_CREDIT_COSTS } from '../../../lib/featureFlags';
import { getListingPath, formatListingShareText, openWhatsAppShare, shareWithImage } from '../../../lib/utils';
import { useSupabase } from '../../../hooks/useSupabase';
import { usePhase } from '../../../contexts/PhaseContext';
import { supabase } from '../../../lib/supabase';

interface ListingSuccessModalProps {
  show: boolean;
  onClose: () => void;
  isEditing: boolean;
  createdListingId: string | null;
  /** Pour enrichir le texte de partage */
  listingTitle?: string;
  listingPrice?: number;
  listingDistrict?: string;
  listingPhoto?: string | null;
}

const BOOST_WEEK = BOOST_CREDIT_COSTS.find((o) => o.days === 7)!;

export const ListingSuccessModal: React.FC<ListingSuccessModalProps> = ({
  show,
  onClose,
  isEditing,
  createdListingId,
  listingTitle,
  listingPrice,
  listingDistrict,
  listingPhoto,
}) => {
  const navigate = useNavigate();
  const { user } = useSupabase();
  const { enableBoost } = usePhase();
  const [loadingBoost, setLoadingBoost] = useState(false);

  const handleClose = () => {
    onClose();
    if (createdListingId) {
      navigate(getListingPath(createdListingId));
    }
  };

  const handleShareWhatsApp = () => {
    if (!createdListingId || !listingTitle || listingPrice == null) return;
    const { text } = formatListingShareText({
      id: createdListingId,
      title: listingTitle,
      price: listingPrice,
      district: listingDistrict,
    });
    openWhatsAppShare(text);
  };

  const handleShareGeneric = async () => {
    if (!createdListingId || !listingTitle || listingPrice == null) return;
    const { title, text } = formatListingShareText({
      id: createdListingId,
      title: listingTitle,
      price: listingPrice,
      district: listingDistrict,
    });
    const res = await shareWithImage(title, text, listingPhoto);
    if (res.copied) {
      toast.success('Lien et description copiés ! Collez dans votre statut WhatsApp ou sur Facebook.', { duration: 5000 });
    }
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={handleClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            className="relative bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl"
            initial={{ opacity: 0, y: 40, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          >
            {/* Close */}
            <button
              onClick={handleClose}
              aria-label="Fermer"
              className="absolute top-3 right-3 w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
            >
              <X className="w-4 h-4 text-gray-500" />
            </button>

            <div className="p-6 pt-10 text-center">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 500, delay: 0.1 }}
              >
                <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-9 h-9 text-green-600" />
                </div>
              </motion.div>

              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                <h2 className="text-xl font-bold mb-1" style={{ color: 'var(--color-on-surface)' }}>
                  {isEditing ? 'Annonce modifiée' : 'Votre annonce est en ligne'}
                </h2>
                <p className="text-sm mb-5" style={{ color: 'var(--color-on-surface-variant)' }}>
                  {isEditing ? 'Vos modifications ont été enregistrées.' : 'Maintenant, faites-la voir. Vos contacts WhatsApp sont vos premiers clients.'}
                </p>
              </motion.div>

              {/* ── CTA de partage WhatsApp (Levier A — le plus important) ── */}
              {!isEditing && createdListingId && listingTitle && (
                <motion.div
                  className="space-y-2.5 mb-5"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.25 }}
                >
                  <button
                    type="button"
                    onClick={handleShareWhatsApp}
                    className="w-full h-12 rounded-2xl bg-[#25D366] hover:bg-[#20BA5C] text-white font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-green-500/25 active:scale-95 transition-all"
                  >
                    <MessageCircle className="w-5 h-5" />
                    Mettre en Statut WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={handleShareGeneric}
                    className="w-full h-11 rounded-2xl bg-white border border-gray-200 text-gray-700 font-bold text-xs flex items-center justify-center gap-2 hover:bg-gray-100 active:scale-95 transition-all"
                  >
                    <Share2 className="w-4 h-4 text-orange-500" />
                    Autre partage
                  </button>
                </motion.div>
              )}

              {/* Boost upsell — utilise usePhase() au lieu du flag statique */}
              {enableBoost && !isEditing && createdListingId && (
                <motion.div
                  className="rounded-2xl p-4 mb-5 text-left border-2"
                  style={{ borderColor: 'var(--color-primary-100)', background: 'var(--color-primary-50)' }}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.35 }}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'var(--gradient-primary)' }}>
                      <Zap className="w-5 h-5 text-white" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-sm font-bold mb-0.5" style={{ color: 'var(--color-on-surface)' }}>Boostez votre annonce</h3>
                      <p className="text-xs leading-relaxed mb-2.5" style={{ color: 'var(--color-on-surface-variant)' }}>
                        Apparaît en tête des résultats pendant {BOOST_WEEK.label} pour {BOOST_WEEK.credits} crédits.
                      </p>
                      <Button
                        variant="filled"
                        color="primary"
                        size="sm"
                        loading={loadingBoost}
                        icon={<Zap className="w-4 h-4" />}
                        onClick={async () => {
                          if (!user) {
                            toast.error('Vous devez être connecté.');
                            return;
                          }
                          // Boost en crédits (buy_boost_with_credits). L'ancien
                          // paiement direct « boost » n'était pas accepté par le
                          // serveur de paiement : le bouton échouait toujours.
                          setLoadingBoost(true);
                          try {
                            const { data, error } = await (supabase as any).rpc('buy_boost_with_credits', {
                              p_listing_id: createdListingId,
                              p_duration_days: BOOST_WEEK.days,
                            });
                            if (error) throw error;
                            if (data?.success) {
                              toast.success('Annonce boostée !');
                              handleClose();
                            } else if (data?.reason === 'insufficient_credits') {
                              toast.error('Crédits insuffisants : rechargez votre solde.');
                              navigate('/acheter-pack');
                            } else {
                              toast.error('Boost impossible pour le moment.');
                            }
                          } catch (e) {
                            console.error(e);
                            toast.error('Erreur lors du boost');
                          } finally {
                            setLoadingBoost(false);
                          }
                        }}
                      >
                        Booster {BOOST_WEEK.label} ({BOOST_WEEK.credits} crédits)
                      </Button>
                    </div>
                  </div>
                </motion.div>
              )}

              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
                <Button
                  variant="tonal"
                  color="primary"
                  fullWidth
                  onClick={handleClose}
                >
                  Voir mon annonce
                </Button>
                {!isEditing && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => window.location.assign('/create-listing')}
                      className="h-11 rounded-2xl text-sm font-semibold text-[#E65100] hover:bg-[#FFF4E6]"
                    >
                      Publier un autre article
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/profile?tab=listings')}
                      className="h-11 rounded-2xl text-sm font-semibold text-[#E65100] hover:bg-[#FFF4E6]"
                    >
                      Voir ma boutique
                    </button>
                  </div>
                )}
              </motion.div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
