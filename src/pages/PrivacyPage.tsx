import React from 'react';
import { Shield, UserCheck, Database, Share2, Lock, FileKey, Cookie, RefreshCw, Globe, Eye, Trash2, Server, Mail, ShieldAlert } from 'lucide-react';
import { useSEO } from '../hooks/useSEO';
import { Card } from '../components/ui/Card';
import { CONTACT, PAYMENT_NETWORKS, LEGAL_LAST_UPDATED } from '../content/legalFacts';

export default function PrivacyPage() {
  useSEO('Politique de Confidentialité : Protection de vos données', {
    description: 'Découvrez comment DaloaMarket protège vos données personnelles et votre vie privée.',
    canonical: 'https://daloamarket.com/privacy'
  });

  return (
    <div className="min-h-screen bg-gray-50/70 px-4 py-5 pb-28 sm:px-6 sm:py-8 lg:px-6">
      <Card className="mx-auto max-w-3xl p-5 sm:p-7 lg:p-10 rounded-3xl border border-gray-100 shadow-lg shadow-gray-200/50">
        {/* Header */}
        <div className="rounded-3xl bg-gradient-to-br from-orange-500 to-amber-600 px-5 py-6 text-center text-white mb-6">
          <div className="w-12 h-12 flex items-center justify-center mx-auto mb-3 bg-white rounded-2xl p-2 shadow-lg">
            <img src="/logo.png" alt="DaloaMarket" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight mb-2">
            Politique de Confidentialité
          </h1>
          <p className="text-xs sm:text-sm text-orange-100 max-w-lg mx-auto">
            Dernière mise à jour : {LEGAL_LAST_UPDATED}. DaloaMarket s'engage à protéger vos données personnelles.
          </p>
        </div>

        <div className="space-y-6 sm:space-y-8 text-[var(--color-on-surface)]">
          {/* Section 1 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <UserCheck className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">1. Introduction et principes généraux</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <p>La protection de vos données personnelles est une priorité pour DaloaMarket. La présente Politique de Confidentialité explique quelles données nous collectons, comment nous les utilisons, avec qui nous les partageons, et quels sont vos droits.</p>
                  <p>Cette politique s'applique à tous les services fournis par DaloaMarket via notre site web <strong>daloamarket.com</strong> et notre application mobile.</p>
                  <p>Nous traitons vos données conformément à la loi ivoirienne relative à la protection des données à caractère personnel et aux principes de minimisation, transparence et sécurité.</p>
                  <p>En utilisant DaloaMarket, vous acceptez les pratiques décrites dans la présente politique. Si vous n'êtes pas d'accord, veuillez ne pas utiliser nos services.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 2 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <Database className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">2. Données collectées</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">2.1 Données fournies par l'utilisateur</h4>
                  <p>Lors de votre inscription et de l'utilisation de la Plateforme, nous collectons :</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li><strong className="text-[var(--color-on-surface)]">Identifiants :</strong> adresse email, mot de passe (chiffré)</li>
                    <li><strong className="text-[var(--color-on-surface)]">Profil :</strong> nom complet, photo de profil (optionnelle), numéro de téléphone, quartier/commune</li>
                    <li><strong className="text-[var(--color-on-surface)]">Annonces :</strong> titres, descriptions, prix, photos, catégorie, état, localisation, stock</li>
                    <li><strong className="text-[var(--color-on-surface)]">Messages :</strong> contenu des échanges entre utilisateurs via notre messagerie intégrée</li>
                    <li><strong className="text-[var(--color-on-surface)]">Avis :</strong> évaluations et commentaires laissés sur les profils vendeurs</li>
                    <li><strong className="text-[var(--color-on-surface)]">Boutique :</strong> nom de boutique, bannière, logo, description, couleur de thème</li>
                    <li><strong className="text-[var(--color-on-surface)]">Commandes et livraison :</strong> adresse de livraison, coordonnées GPS du point de livraison, photos de livraison</li>
                    <li><strong className="text-[var(--color-on-surface)]">Coordonnées de versement (vendeurs et livreurs) :</strong> réseau Mobile Money choisi et numéro de téléphone sur lequel vos gains doivent être versés</li>
                    <li><strong className="text-[var(--color-on-surface)]">Retours et signalements :</strong> avis envoyés via le formulaire de retour, signalements d'annonces ou d'utilisateurs, messages adressés au support</li>
                  </ul>

                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">2.2 Données collectées automatiquement</h4>
                  <p>Lors de votre navigation, nous collectons automatiquement :</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li><strong className="text-[var(--color-on-surface)]">Consultation des annonces :</strong> nombre de vues par annonce. Si vous n'êtes pas connecté, un identifiant aléatoire est enregistré dans votre navigateur pour éviter de compter plusieurs fois la même visite ; il n'est rattaché à aucune identité.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Adresse IP :</strong> nous enregistrons l'adresse IP utilisée lors de votre inscription ainsi que la dernière adresse IP de connexion, afin de détecter les comptes frauduleux et les abus. Une adresse IP à l'origine d'abus répétés peut être bloquée.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Données techniques :</strong> type de navigateur, système d'exploitation, identifiant de l'appareil</li>
                    <li><strong className="text-[var(--color-on-surface)]">Données de localisation :</strong> position GPS, uniquement lorsque vous utilisez les fonctionnalités de livraison ou de géolocalisation, et après autorisation de votre appareil. Les coordonnées du point de livraison et, le cas échéant, celles de votre boutique ou de votre annonce sont conservées avec la commande ou l'annonce concernée.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Empreinte d'identifiant :</strong> à la suppression d'un compte, nous conservons une empreinte cryptographique irréversible (SHA-256) de son adresse e-mail et de son identifiant de connexion (jamais l'adresse elle-même, et l'empreinte ne permet pas de la retrouver). Elle sert uniquement à reconnaître la réinscription d'une personne dont le compte avait été banni ou signalé.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Notifications :</strong> si vous les activez, un jeton de notification propre à votre appareil, nécessaire pour vous envoyer les alertes de commande et de message. Vous pouvez les désactiver à tout moment dans les réglages de votre appareil.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Cookies et stockage local essentiels :</strong> pour maintenir votre session et vos préférences d'affichage</li>
                  </ul>

                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">2.3 Données de paiement</h4>
                  <p>Pour les commandes avec paiement sécurisé, les transactions sont traitées par nos prestataires de paiement agréés (SasPay, Money Fusion). <strong>DaloaMarket ne collecte ni ne stocke vos identifiants de paiement</strong> : code secret Mobile Money, code PIN, identifiants bancaires ou numéro de carte ne transitent jamais par nos serveurs. La saisie s'effectue exclusivement sur l'interface de notre prestataire de paiement.</p>
                  <p>Nous conservons en revanche l'historique de vos transactions (montant, date, statut, type de service) pour la gestion de votre compte et la résolution d'éventuels litiges. Si vous vendez ou livrez sur la Plateforme, nous conservons également le numéro Mobile Money que vous avez renseigné pour recevoir vos versements : il nous est indispensable pour vous payer.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 3 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <Server className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">3. Utilisation des données</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <p>Nous utilisons vos données pour les finalités suivantes :</p>
                  
                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">3.1 Fourniture du service</h4>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Créer et gérer votre compte utilisateur</li>
                    <li>Publier et afficher vos annonces</li>
                    <li>Permettre la messagerie entre acheteurs et vendeurs</li>
                    <li>Afficher les informations pertinentes sur les profils publics</li>
                    <li>Traiter les commandes, le paiement sécurisé (escrow) et le suivi de livraison</li>
                  </ul>

                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">3.2 Amélioration du service</h4>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Analyser l'utilisation de la Plateforme pour en améliorer les performances</li>
                    <li>Détecter et prévenir les activités frauduleuses</li>
                    <li>Personnaliser l'affichage des annonces selon vos intérêts</li>
                  </ul>

                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">3.3 Communication</h4>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Envoyer des notifications essentielles (confirmation de compte, alerte de sécurité)</li>
                    <li>Répondre à vos demandes d'assistance</li>
                    <li>Vous informer des modifications des CGU ou de la politique de confidentialité</li>
                  </ul>

                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">3.4 Base légale du traitement</h4>
                  <p>Le traitement de vos données repose sur :</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li><strong className="text-[var(--color-on-surface)]">L'exécution du contrat :</strong> pour la fourniture des services que vous avez demandés</li>
                    <li><strong className="text-[var(--color-on-surface)]">Votre consentement :</strong> pour les finalités optionnelles (ex : notifications push)</li>
                    <li><strong className="text-[var(--color-on-surface)]">L'intérêt légitime :</strong> pour la sécurité, la prévention de la fraude, et l'amélioration de la Plateforme</li>
                    <li><strong className="text-[var(--color-on-surface)]">L'obligation légale :</strong> pour répondre aux demandes des autorités compétentes</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* Section 4 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <Share2 className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">4. Partage et divulgation des données</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">4.1 Données publiques</h4>
                  <p>Certaines informations de votre profil sont publiques et visibles par les autres utilisateurs : votre nom complet, votre photo de profil, votre quartier, vos évaluations, et le contenu de vos annonces. Ne publiez pas d'informations que vous souhaitez garder privées.</p>
                  
                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">4.2 Prestataires de services & Livreurs Affiliés</h4>
                  <p>Nous partageons des données avec les prestataires et partenaires suivants, strictement dans le cadre du fonctionnement de la Plateforme :</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li><strong className="text-[var(--color-on-surface)]">Livreurs (réseau DaloaDelivery ou livreurs affiliés à un vendeur) :</strong> lorsqu'une commande est passée, les coordonnées nécessaires à la livraison (nom, téléphone, adresse et point GPS) sont transmises au livreur désigné, pour la seule durée de la course.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Supabase :</strong> hébergement de la base de données, authentification et stockage des fichiers (photos d'annonces, avatars, bannières de boutique). Les e-mails transactionnels (confirmation d'inscription, réinitialisation de mot de passe) sont également expédiés via ce service.</li>
                    <li><strong className="text-[var(--color-on-surface)]">WhatsApp (Meta Platforms) :</strong> si vous utilisez notre assistant WhatsApp, votre numéro WhatsApp, votre nom de profil, vos messages et les photos que vous envoyez transitent par WhatsApp Business (Cloud API). Nous nous en servons uniquement pour relier votre compte, créer vos annonces et vos commandes, et vous répondre. Le lien entre votre numéro et votre compte est conservé jusqu'à ce que vous le supprimiez (option « Délier WhatsApp » de l'assistant). Une démarche en cours (annonce, commande) est abandonnée après 30 minutes d'inactivité, et les identifiants techniques des messages reçus sont purgés régulièrement. Les annonces et commandes créées suivent les règles de conservation de la section 7.</li>
                    <li><strong className="text-[var(--color-on-surface)]">SasPay & Money Fusion :</strong> traitement des paiements et des versements Mobile Money ({PAYMENT_NETWORKS})</li>
                    <li><strong className="text-[var(--color-on-surface)]">Mapbox :</strong> affichage des cartes et calcul des itinéraires de livraison</li>
                    <li><strong className="text-[var(--color-on-surface)]">Expo (Apple et Google pour l'acheminement) :</strong> envoi des notifications push vers l'application mobile, si vous les avez activées</li>
                    <li><strong className="text-[var(--color-on-surface)]">Netlify et Render :</strong> hébergement du site et du service de paiement</li>
                  </ul>
                  <p>Ces prestataires sont tenus de protéger vos données et de ne les utiliser que pour les services spécifiés. Certains d'entre eux hébergent des données en dehors de la Côte d'Ivoire, notamment en Europe ; les transferts sont encadrés par les engagements contractuels de ces prestataires.</p>

                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">4.3 Obligations légales</h4>
                  <p>Nous pouvons divulguer vos données si la loi ivoirienne nous y oblige, notamment sur demande des autorités judiciaires compétentes, dans le cadre d'une procédure légale, ou pour protéger les droits, la propriété ou la sécurité de DaloaMarket, de ses utilisateurs ou du public.</p>

                  <h4 className="font-semibold text-[var(--color-on-surface)] mt-3">4.4 Pas de vente de données</h4>
                  <p><strong className="text-[var(--color-on-surface)]">DaloaMarket ne vend pas vos données personnelles.</strong> Nous ne monnayons pas vos informations auprès d'annonceurs, de courtiers en données, ou de tiers commerciaux.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 5 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <Lock className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">5. Sécurité des données</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <p>Nous mettons en œuvre des mesures de sécurité techniques et organisationnelles appropriées pour protéger vos données :</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li><strong className="text-[var(--color-on-surface)]">Chiffrement :</strong> toutes les données en transit sont protégées par le protocole TLS (HTTPS). Les mots de passe sont hachés avec des algorithmes modernes (bcrypt).</li>
                    <li><strong className="text-[var(--color-on-surface)]">Contrôle d'accès :</strong> l'accès aux données est strictement limité aux membres de l'équipe qui en ont besoin pour fournir le service.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Row Level Security (RLS) :</strong> notre base de données Supabase est configurée avec des politiques de sécurité au niveau des lignes pour garantir que chaque utilisateur n'accède qu'à ses propres données.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Surveillance :</strong> nous surveillons les accès non autorisés et les comportements suspects.</li>
                  </ul>
                  <p>Cependant, aucun système de sécurité n'est infaillible. En cas de violation de données, nous nous engageons à vous en informer dans les meilleurs délais et à prendre les mesures correctives nécessaires.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 6 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <Cookie className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">6. Cookies et technologies similaires</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <p>Nous n'utilisons que des cookies et du stockage local strictement nécessaires au fonctionnement de la Plateforme :</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li><strong className="text-[var(--color-on-surface)]">Session :</strong> maintient votre connexion active d'une page à l'autre et d'une visite à l'autre.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Préférences :</strong> mémorise vos préférences d'affichage.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Identifiant de visite anonyme :</strong> un identifiant aléatoire stocké dans votre navigateur, servant uniquement à ne pas comptabiliser plusieurs fois la même consultation d'annonce. Il n'est rattaché à aucune identité et n'est transmis à aucun tiers.</li>
                  </ul>
                  <p><strong className="text-[var(--color-on-surface)]">Nous n'utilisons aucun cookie publicitaire, aucun traceur tiers et aucun pixel de suivi</strong> à des fins de profilage commercial ou de mesure d'audience publicitaire. Aucune donnée de navigation n'est transmise à une régie publicitaire ou à un réseau social.</p>
                  <p>Vous pouvez configurer votre navigateur pour bloquer les cookies. Cela peut toutefois affecter le bon fonctionnement de la Plateforme, notamment la connexion à votre compte.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 7 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <FileKey className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">7. Conservation des données</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <p>Nous conservons vos données personnelles pendant la durée nécessaire aux finalités pour lesquelles elles ont été collectées, sans excéder les durées suivantes :</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li><strong className="text-[var(--color-on-surface)]">Données de compte :</strong> pendant toute la durée de vie de votre compte. La suppression prend effet immédiatement : nom, téléphone, adresse e-mail, photos et documents sont effacés ou rendus anonymes sans délai, et l'accès est révoqué définitivement.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Annonces :</strong> jusqu'à leur suppression par vos soins. Une annonce supprimée cesse immédiatement d'être visible des autres utilisateurs.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Messages :</strong> 24 mois au maximum, afin de vous donner accès à l'historique de vos échanges et de permettre au support d'instruire un éventuel litige. Une purge automatique hebdomadaire efface les plus anciens.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Empreintes d'identifiants de comptes supprimés :</strong> 3 ans, au titre de la prévention de la fraude, puis effacement automatique.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Données de transaction :</strong> jusqu'à 10 ans, conformément aux obligations comptables et fiscales ivoiriennes. Cette conservation s'impose à nous et survit à la suppression de votre compte.</li>
                    <li><strong className="text-[var(--color-on-surface)]">Adresses IP et journaux techniques :</strong> 12 mois au plus, pour la sécurité, la prévention de la fraude et le diagnostic d'incidents.</li>
                  </ul>
                  <p>Si vous souhaitez connaître précisément les données que nous détenons encore à votre sujet à un instant donné, écrivez-nous à {CONTACT.support}.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 8 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <Eye className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">8. Vos droits</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <p>conformément à la législation ivoirienne sur la protection des données à caractère personnel, vous disposez des droits suivants :</p>
                  
                  <div className="grid gap-3 mt-3">
                    <div className="flex gap-3 p-3 rounded-xl bg-gray-50">
                      <Eye className="w-5 h-5 text-[var(--color-primary)] flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-sm text-[var(--color-on-surface)]">Droit d'accès</p>
                        <p className="text-xs">Vous pouvez demander une copie des données personnelles que nous détenons à votre sujet.</p>
                      </div>
                    </div>
                    <div className="flex gap-3 p-3 rounded-xl bg-gray-50">
                      <RefreshCw className="w-5 h-5 text-[var(--color-primary)] flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-sm text-[var(--color-on-surface)]">Droit de rectification</p>
                        <p className="text-xs">Vous pouvez corriger des données inexactes ou incomplètes à tout moment depuis vos paramètrès de profil.</p>
                      </div>
                    </div>
                    <div className="flex gap-3 p-3 rounded-xl bg-gray-50">
                      <Trash2 className="w-5 h-5 text-[var(--color-error)] flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-sm text-[var(--color-on-surface)]">Droit à l'effacement</p>
                        <p className="text-xs">Vous pouvez supprimer votre compte vous-même depuis l'application mobile (Paramètres → Supprimer mon compte), ou nous en faire la demande par e-mail, sous réserve des obligations légales de conservation.</p>
                      </div>
                    </div>
                    <div className="flex gap-3 p-3 rounded-xl bg-gray-50">
                      <Ban className="w-5 h-5 text-[var(--color-primary)] flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-sm text-[var(--color-on-surface)]">Droit d'opposition</p>
                        <p className="text-xs">Vous pouvez vous opposer au traitement de vos données pour des motifs légitimes.</p>
                      </div>
                    </div>
                    <div className="flex gap-3 p-3 rounded-xl bg-gray-50">
                      <Share2 className="w-5 h-5 text-[var(--color-primary)] flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-sm text-[var(--color-on-surface)]">Droit à la portabilité</p>
                        <p className="text-xs">Vous pouvez demander à recevoir vos données dans un format structuré et lisible.</p>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3">Pour exercer ces droits, contactez-nous à <strong>support@daloamarket.com</strong>. Nous répondrons à votre demande dans un délai de 30 jours maximum. Une preuve d'identité pourra vous être demandée.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 9 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <ShieldAlert className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">9. Mineurs</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <p>La Plateforme DaloaMarket n'est pas destinée aux personnes de moins de 16 ans. Nous ne collectons pas sciemment des données personnelles auprès de mineurs de moins de 16 ans.</p>
                  <p>Si vous êtes parent ou tuteur et que vous apprenez que votre enfant nous a fourni des données personnelles sans votre consentement, contactez-nous à <strong>support@daloamarket.com</strong>. Nous prendrons les mesures nécessaires pour supprimer ces informations.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 10 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <RefreshCw className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">10. Modifications de la politique</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <p>Nous pouvons mettre à jour cette politique de confidentialité pour refléter les évolutions de nos pratiques, de nos services, ou de la réglementation applicable.</p>
                  <p>En cas de modification substantielle, nous vous en informerons par email (à l'adresse associée à votre compte) ou par une notification visible sur la Plateforme au moins 15 jours avant l'entrée en vigueur des modifications.</p>
                  <p>Votre utilisation continuée de la Plateforme après l'entrée en vigueur des modifications vaut acceptation de la nouvelle politique.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 11 */}
          <section>
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0 mt-0.5">
                <Mail className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              <div>
                <h2 className="text-lg font-bold mb-3">11. Contact et réclamations</h2>
                <div className="space-y-2 text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  <p>Pour toute question, demande d'exercice de vos droits, ou réclamation relative à la protection de vos données :</p>
                  <ul className="space-y-2 mt-2">
                    <li className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0">
                        <Mail className="w-3 h-3 text-[var(--color-primary)]" />
                      </span>
                      <span><strong className="text-[var(--color-on-surface)]">Email :</strong> support@daloamarket.com</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0">
                        <Globe className="w-3 h-3 text-[var(--color-primary)]" />
                      </span>
                      <span><strong className="text-[var(--color-on-surface)]">Site :</strong> daloamarket.com</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded bg-[var(--color-primary-50)] flex items-center justify-center flex-shrink-0">
                        <MapPinIcon className="w-3 h-3 text-[var(--color-primary)]" />
                      </span>
                      <span><strong className="text-[var(--color-on-surface)]">Adresse :</strong> Daloa, Côte d'Ivoire</span>
                    </li>
                  </ul>
                  <p className="mt-3">Si vous estimez que vos droits n'ont pas été respectés, vous avez la possibilité d'introduire une réclamation auprès de l'Autorité de Régulation des Télécommunications/TIC de Côte d'Ivoire (ARTCI), l'autorité compétente en matière de protection des données.</p>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Footer note */}
        <div className="mt-10 pt-6 border-t border-gray-100 text-center text-xs text-[var(--color-on-surface-variant)]">
          <p>© {new Date().getFullYear()} DaloaMarket. Tous droits réservés.</p>
        </div>
      </Card>
    </div>
  );
}

function MapPinIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function Ban({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" /><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
    </svg>
  );
}
