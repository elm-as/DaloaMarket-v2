import React from 'react';
import type { FieldErrors, UseFormRegister, UseFormSetValue } from 'react-hook-form';
import type { ListingVariant } from '../../../types/listing';
import type { ListingFormValues } from './listingCreatePayload';
import { ListingPhotosSection } from './ListingPhotosSection';
import { ListingGeneralInfoSection } from './ListingGeneralInfoSection';
import { ListingDetailsSection } from './ListingDetailsSection';
import { ListingPricingSection } from './ListingPricingSection';
import { ListingLogisticsSection } from './ListingLogisticsSection';

interface ListingCreateStepContentProps {
  currentStep: number;
  isEditing: boolean;
  photos: File[];
  setPhotos: React.Dispatch<React.SetStateAction<File[]>>;
  existingPhotos: string[];
  setexistingPhotos: React.Dispatch<React.SetStateAction<string[]>>;
  register: UseFormRegister<ListingFormValues>;
  errors: FieldErrors<ListingFormValues>;
  setValue: UseFormSetValue<ListingFormValues>;
  watchCategory: string;
  watchCondition: string;
  watchDescription: string;
  priceNum: number;
  sellerFee: number;
  discountPercent: number;
  netPayout: number;
  sellerFeeRate: number;
  isPro: boolean;
  variants: ListingVariant[];
  onVariantsChange: (nextVariants: ListingVariant[]) => void;
  hasOriginalPrice?: boolean;
}

/**
 * Affiche les champs correspondants à l'étape active du assistant de publication Web.
 */
export const ListingCreateStepContent: React.FC<ListingCreateStepContentProps> = ({
  currentStep,
  isEditing,
  photos,
  setPhotos,
  existingPhotos,
  setexistingPhotos,
  register,
  errors,
  setValue,
  watchCategory,
  watchCondition,
  watchDescription,
  priceNum,
  sellerFee,
  discountPercent,
  netPayout,
  sellerFeeRate,
  isPro,
  variants,
  onVariantsChange,
  hasOriginalPrice,
}) => (
  <div className="space-y-5">
    {/* Maquette Publier : 1 photos, 2 c'est quoi et combien, 3 livraison */}
    {currentStep === 1 && (
      <ListingPhotosSection
        photos={photos}
        setPhotos={setPhotos}
        existingPhotos={existingPhotos}
        setexistingPhotos={setexistingPhotos}
        isEditing={isEditing}
      />
    )}

    {currentStep === 2 && (
      <>
        <ListingGeneralInfoSection register={register} errors={errors} mode="title_only" />
        <ListingDetailsSection
          register={register}
          errors={errors}
          watchCategory={watchCategory}
          watchCondition={watchCondition}
          setValue={setValue}
        />
        <ListingPricingSection
          register={register}
          errors={errors}
          setValue={setValue}
          category={watchCategory}
          priceNum={priceNum}
          sellerFee={sellerFee}
          discountPercent={discountPercent}
          netPayout={netPayout}
          sellerFeeRate={sellerFeeRate}
          isPro={isPro}
          variants={variants}
          onVariantsChange={onVariantsChange}
          hasOriginalPrice={hasOriginalPrice}
        />
        <ListingGeneralInfoSection
          register={register}
          errors={errors}
          watchDescription={watchDescription}
          setValue={setValue}
          mode="description_only"
        />
      </>
    )}

    {currentStep === 3 && <ListingLogisticsSection register={register} errors={errors} hasVariants={variants.length > 0} />}
  </div>
);
