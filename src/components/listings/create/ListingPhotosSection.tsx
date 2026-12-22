import React from 'react';
import { Camera, X, AlertTriangle } from 'lucide-react';
import PhotoUploader from '../PhotoUploader';
import { WhatsAppIcon } from '../../ui/WhatsAppIcon';
import { whatsAppBotUrl } from '../../../lib/support';

interface ListingPhotosSectionProps {
  photos: File[];
  setPhotos: React.Dispatch<React.SetStateAction<File[]>>;
  existingPhotos: string[];
  setexistingPhotos: React.Dispatch<React.SetStateAction<string[]>>;
  isEditing: boolean;
}

export const ListingPhotosSection: React.FC<ListingPhotosSectionProps> = ({
  photos,
  setPhotos,
  existingPhotos,
  setexistingPhotos,
  isEditing,
}) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-600">Les annonces avec 3 photos ou plus se vendent 2 fois plus vite.</p>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-gray-500">
          {photos.length + existingPhotos.length}/5
        </span>
      </div>

      {!isEditing && photos.length === 0 && (
        <a
          href={whatsAppBotUrl('vendre')}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#128C4B] hover:underline"
        >
          <WhatsAppIcon size={18} className="shrink-0" />
          Plus simple sur WhatsApp ? Envoyez-nous vos photos
        </a>
      )}

      {existingPhotos.length > 0 && (
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 mb-2">
          {existingPhotos.map((url, index) => (
            <div key={index} className="relative aspect-square rounded-2xl overflow-hidden bg-gray-100 group border border-gray-200 shadow-2xs">
              <img src={url} alt={`Photo ${index + 1}`} className="w-full h-full object-cover" />
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => setexistingPhotos((prev) => prev.filter((_, i) => i !== index))}
                  className="absolute top-1 right-1 w-6 h-6 bg-black/70 backdrop-blur-sm rounded-full flex items-center justify-center text-white hover:bg-red-500 active:scale-95 transition-all shadow-sm"
                  aria-label={`Supprimer la photo ${index + 1}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {isEditing ? (
        <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200/80 rounded-2xl text-xs font-semibold text-amber-800">
          <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-600" />
          Les photos ne peuvent pas être modifiées après publication.
        </div>
      ) : (
        <PhotoUploader images={photos} onImagesChange={setPhotos} maxImages={5 - existingPhotos.length} />
      )}
      {!isEditing && (
        <p className="flex items-start gap-2 text-[13px] text-gray-500">
          <Camera className="mt-0.5 h-4 w-4 shrink-0 text-[#E65100]" />
          En lumière du jour, sur un fond uni. La première photo sert de couverture.
        </p>
      )}
    </div>
  );
};

export default ListingPhotosSection;
