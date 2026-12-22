import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useSupabase } from '../hooks/useSupabase';
import { usePageTitle } from '../hooks/usePageTitle';
import { useDistrict } from '../lib/district';
import { DALOA_DISTRICT_COORDINATES, DISTANCE_RULE, clampBillableDistanceKm, resolveBuyerPoint } from '../lib/daloaGeo';
import { DELIVERY_MIN, calculateDeliveryFee, haversineDistance } from '../lib/delivery';
import { cleanIvorianPhone, expressErrorMessage, type ExpressPayer } from '../lib/express';
import { DISTRICTS as ALL_DISTRICTS, cn, formatPrice } from '../lib/utils';
import { ExpressRouteCard, type ExpressStop } from '../components/express/ExpressRouteCard';
import { ExpressPackageSection } from '../components/express/ExpressPackageSection';
import { ExpressSuccessCard } from '../components/express/ExpressSuccessCard';

const DISTRICTS = [...new Set([...ALL_DISTRICTS, ...Object.keys(DALOA_DISTRICT_COORDINATES)])].sort((a, b) => a.localeCompare(b, 'fr'));
const DRAFT_KEY = 'dm_express_draft_v1';

interface Draft {
  from: ExpressStop;
  to: ExpressStop;
  senderPhone: string;
  recipientPhone: string;
  recipientName: string;
  packageType: string;
  packageDescription: string;
  isSealed: boolean;
  isFragile: boolean;
  payer: ExpressPayer;
}

const EMPTY: Draft = {
  from: { district: '', landmark: '' },
  to: { district: '', landmark: '' },
  senderPhone: '',
  recipientPhone: '',
  recipientName: '',
  packageType: 'parcel',
  packageDescription: '',
  isSealed: true,
  isFragile: false,
  payer: 'sender',
};

type FieldErrors = Partial<Record<'from' | 'to' | 'senderPhone' | 'recipientPhone', string>>;

/** La saisie survit à la connexion : le compte n'est demandé qu'au moment d'envoyer. */
function readDraft(): Draft {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

const inputClass = (invalid?: boolean) =>
  cn(
    'mt-1.5 h-12 w-full rounded-xl border bg-white px-3.5 text-base text-gray-900 placeholder:text-gray-400 focus:outline-none',
    invalid ? 'border-red-500' : 'border-gray-200 focus:border-[#FF9800]'
  );

const PAYERS: { id: ExpressPayer; label: string; hint: string }[] = [
  { id: 'sender', label: 'Moi', hint: 'En espèces, au départ' },
  { id: 'recipient', label: 'La personne qui reçoit', hint: 'En espèces, à l’arrivée' },
];

const ExpressDeliveryPage: React.FC = () => {
  usePageTitle('Envoyer un colis');
  const navigate = useNavigate();
  const { user, userProfile } = useSupabase();
  const myDistrict = useDistrict();

  const [draft, setDraft] = useState<Draft>(readDraft);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<{ orderId: string; fee: number; pickupOtp: string; deliveryOtp: string } | null>(null);

  const patch = (changes: Partial<Draft>, cleared?: keyof FieldErrors) => {
    setDraft((d) => ({ ...d, ...changes }));
    if (cleared) setErrors((e) => ({ ...e, [cleared]: undefined }));
  };

  // On part de ce qu'on sait déjà : son quartier et son numéro.
  useEffect(() => {
    if (!myDistrict || !DISTRICTS.includes(myDistrict)) return;
    setDraft((d) => (d.from.district ? d : { ...d, from: { ...d.from, district: myDistrict } }));
  }, [myDistrict]);
  useEffect(() => {
    const phone = userProfile?.phone;
    if (phone) setDraft((d) => (d.senderPhone ? d : { ...d, senderPhone: phone }));
  }, [userProfile?.phone]);

  useEffect(() => {
    try {
      if (created) sessionStorage.removeItem(DRAFT_KEY);
      else sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // stockage indisponible
    }
  }, [draft, created]);

  const quote = useMemo(() => {
    if (!draft.from.district || !draft.to.district) return null;
    // Même calcul que le serveur, qui fixe le prix final à partir des quartiers.
    const straightKm = haversineDistance(
      resolveBuyerPoint(null, draft.from.district),
      resolveBuyerPoint(null, draft.to.district)
    );
    const roadKm = clampBillableDistanceKm(straightKm * DISTANCE_RULE.roadFactor);
    return {
      fee: calculateDeliveryFee(roadKm),
      // Le livreur rejoint le départ puis roule en ville (environ 3 min par km à moto).
      minutes: Math.max(15, Math.round((10 + roadKm * 3) / 5) * 5),
    };
  }, [draft.from.district, draft.to.district]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');

    const senderPhone = cleanIvorianPhone(draft.senderPhone);
    const recipientPhone = cleanIvorianPhone(draft.recipientPhone);
    const found: FieldErrors = {
      from: draft.from.district ? undefined : 'Choisissez le quartier de départ.',
      to: draft.to.district ? undefined : 'Choisissez le quartier d’arrivée.',
      senderPhone: senderPhone ? undefined : 'Écrivez votre numéro à 10 chiffres.',
      recipientPhone: recipientPhone ? undefined : 'Écrivez son numéro à 10 chiffres.',
    };
    setErrors(found);
    const first = (['from', 'to', 'senderPhone', 'recipientPhone'] as const).find((k) => found[k]);
    if (first || !quote || !senderPhone || !recipientPhone) {
      const el = document.getElementById(`express-${first}`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.focus({ preventScroll: true });
      return;
    }

    if (!user) {
      navigate('/login', { state: { from: '/express' } });
      return;
    }

    setSubmitting(true);
    try {
      const description =
        [draft.isSealed ? '[Scellé]' : null, draft.isFragile ? '[Fragile]' : null, draft.packageDescription.trim() || null]
          .filter(Boolean)
          .join(' ') || 'Colis';
      const { data, error } = await (supabase as any).rpc('create_express_delivery_run', {
        p_pickup_district: draft.from.district,
        p_pickup_address: draft.from.landmark.trim() || 'Appeler pour le repère',
        p_pickup_lat: null,
        p_pickup_lng: null,
        p_dropoff_district: draft.to.district,
        p_dropoff_address: draft.to.landmark.trim() || 'Appeler pour le repère',
        p_dropoff_lat: null,
        p_dropoff_lng: null,
        p_package_type: draft.packageType,
        p_package_description: description,
        p_sender_name: userProfile?.full_name?.trim() || 'Expéditeur',
        p_sender_phone: senderPhone,
        p_recipient_name: draft.recipientName.trim() || 'Destinataire',
        p_recipient_phone: recipientPhone,
        p_payer_role: draft.payer,
        p_payment_method: draft.payer === 'recipient' ? 'cod' : 'cash',
        p_road_km: null,
      });
      if (error || !data?.success) {
        setSubmitError(expressErrorMessage(data?.reason));
        return;
      }
      setCreated({
        orderId: data.order_id,
        fee: Number(data.delivery_fee || quote.fee),
        pickupOtp: String(data.pickup_otp || ''),
        deliveryOtp: String(data.delivery_otp || ''),
      });
      window.scrollTo(0, 0);
    } catch {
      setSubmitError(expressErrorMessage());
    } finally {
      setSubmitting(false);
    }
  };

  if (created) {
    return (
      <ExpressSuccessCard
        orderId={created.orderId}
        deliveryFee={created.fee}
        pickupOtp={created.pickupOtp}
        deliveryOtp={created.deliveryOtp}
        senderName={userProfile?.full_name?.trim() || ''}
        recipientName={draft.recipientName.trim()}
        recipientPhone={draft.recipientPhone}
        pickupDistrict={draft.from.district}
        dropoffDistrict={draft.to.district}
        payerRole={draft.payer}
      />
    );
  }

  const phoneField = (
    key: 'senderPhone' | 'recipientPhone',
    label: string,
    placeholder: string,
    autoComplete: string
  ) => (
    <div>
      <label htmlFor={`express-${key}`} className="text-[15px] font-semibold text-gray-900">{label}</label>
      <input
        id={`express-${key}`}
        type="tel"
        inputMode="tel"
        autoComplete={autoComplete}
        value={draft[key]}
        onChange={(e) => patch({ [key]: e.target.value }, key)}
        placeholder={placeholder}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `express-${key}-error` : undefined}
        className={cn(inputClass(Boolean(errors[key])), 'tabular-nums')}
      />
      {errors[key] && (
        <p id={`express-${key}-error`} role="alert" className="mt-1 text-[13px] text-red-700">{errors[key]}</p>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 pt-3 lg:px-8 lg:pb-12 lg:pt-8">
      <div className="mb-3 flex items-center gap-2 lg:mb-5">
        <button
          type="button"
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
          aria-label="Retour"
          className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-900"
        >
          <ArrowLeft className="h-[22px] w-[22px]" />
        </button>
        <h1 className="text-[22px] font-extrabold text-gray-900 lg:text-[26px]">Envoyer un colis</h1>
      </div>

      <form onSubmit={handleSubmit} noValidate className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6">
        <div className="space-y-3 pb-4 lg:space-y-4 lg:pb-0">
          <ExpressRouteCard
            districts={DISTRICTS}
            from={draft.from}
            to={draft.to}
            onFrom={(from) => patch({ from }, 'from')}
            onTo={(to) => patch({ to }, 'to')}
            onSwap={() => {
              patch({ from: draft.to, to: draft.from });
              setErrors((e) => ({ ...e, from: undefined, to: undefined }));
            }}
            fromError={errors.from}
            toError={errors.to}
          />

          <section aria-labelledby="express-who" className="rounded-2xl bg-white p-4 sm:p-5">
            <h2 id="express-who" className="text-[17px] font-bold text-gray-900">Qui le livreur appelle ?</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {phoneField('senderPhone', 'Vous', '07 00 00 00 00', 'tel')}
              {phoneField('recipientPhone', 'La personne qui reçoit', '05 00 00 00 00', 'off')}
              <div className="sm:col-start-2">
                <label htmlFor="express-recipient-name" className="text-[15px] font-semibold text-gray-900">
                  Son nom <span className="font-normal text-gray-500">(facultatif)</span>
                </label>
                <input
                  id="express-recipient-name"
                  type="text"
                  autoComplete="off"
                  value={draft.recipientName}
                  onChange={(e) => patch({ recipientName: e.target.value })}
                  placeholder="Koffi Aya"
                  maxLength={80}
                  className={inputClass()}
                />
              </div>
            </div>
          </section>

          <ExpressPackageSection
            packageType={draft.packageType}
            onPackageTypeChange={(packageType) => patch({ packageType })}
            packageDescription={draft.packageDescription}
            onPackageDescriptionChange={(packageDescription) => patch({ packageDescription })}
            isSealed={draft.isSealed}
            onToggleSealed={() => patch({ isSealed: !draft.isSealed })}
            isFragile={draft.isFragile}
            onToggleFragile={() => patch({ isFragile: !draft.isFragile })}
          />

          <fieldset className="rounded-2xl bg-white p-4 sm:p-5">
            <legend className="float-left mb-1 w-full text-[17px] font-bold text-gray-900">Qui paie le livreur ?</legend>
            <div className="clear-both divide-y divide-gray-100">
              {PAYERS.map((p) => (
                <label key={p.id} className="flex min-h-[60px] cursor-pointer items-center justify-between gap-3 py-2">
                  <span>
                    <span className="block text-[15px] font-semibold text-gray-900">{p.label}</span>
                    <span className="block text-[13px] text-gray-500">{p.hint}</span>
                  </span>
                  <input
                    type="radio"
                    name="payer"
                    checked={draft.payer === p.id}
                    onChange={() => patch({ payer: p.id })}
                    className="h-5 w-5 accent-[#FF9800]"
                  />
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        {/* Le prix n'apparaît qu'ici : collé en bas sur téléphone, à droite sur ordinateur. */}
        <aside className="sticky bottom-0 z-20 -mx-4 border-t border-gray-200 bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 lg:top-28 lg:bottom-auto lg:mx-0 lg:rounded-2xl lg:border-0 lg:p-5">
          <div aria-live="polite" className="flex items-baseline justify-between gap-3 lg:block">
            <p className="text-[22px] font-extrabold text-gray-900 tabular-nums lg:text-[32px]">
              {quote ? formatPrice(quote.fee) : <><span className="text-[15px] font-semibold text-gray-600">Dès </span>{formatPrice(DELIVERY_MIN)}</>}
            </p>
            <p className="text-[13px] text-gray-600 lg:mt-1 lg:text-[15px]">
              {quote ? `Livré en ${quote.minutes} min environ` : 'Choisissez les deux quartiers'}
            </p>
          </div>
          {submitError && <p role="alert" className="mt-2 text-[13px] text-red-700">{submitError}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="mt-2.5 flex h-[54px] w-full items-center justify-center rounded-2xl bg-[#FF9800] text-base font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60 lg:mt-4"
          >
            {submitting ? 'Envoi de la demande' : 'Trouver un livreur'}
          </button>
          <p className="mt-4 hidden text-[13px] leading-relaxed text-gray-600 lg:block">
            Vous recevez deux codes : un pour le départ, un pour l’arrivée. Le livreur en a besoin pour prendre et remettre le colis.
          </p>
        </aside>
      </form>
    </div>
  );
};

export default ExpressDeliveryPage;
