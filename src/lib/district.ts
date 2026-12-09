import { useEffect, useState } from 'react';
import { useSupabase } from '../hooks/useSupabase';

/** Même clé que l'app : le quartier choisi sans compte, à la première visite. */
export const PREFERRED_DISTRICT_KEY = 'daloamarket_district_v1';
const EVENT = 'dm-district-change';

export function readStoredDistrict(): string | null {
  try {
    return localStorage.getItem(PREFERRED_DISTRICT_KEY);
  } catch {
    return null;
  }
}

export function saveDistrict(d: string) {
  try {
    localStorage.setItem(PREFERRED_DISTRICT_KEY, d);
  } catch {
    // stockage indisponible
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Quartier affiché « Livré à » : celui du profil, sinon celui choisi à la première visite. */
export function useDistrict(): string | null {
  const { userProfile } = useSupabase();
  const [stored, setStored] = useState<string | null>(readStoredDistrict);
  useEffect(() => {
    const sync = () => setStored(readStoredDistrict());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const fromProfile = (userProfile as { district?: string | null } | null)?.district;
  return fromProfile || stored || null;
}
