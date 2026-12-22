import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';

/**
 * Connexion Apple sur le site, pour retrouver un compte créé sur iPhone.
 * Affichée seulement avec VITE_APPLE_LOGIN=true, une fois Apple activé dans Supabase.
 */
export const AppleLoginButton: React.FC<{ beforeLeave: () => void; onError: (err: unknown) => void }> = ({
  beforeLeave,
  onError,
}) => {
  const [loading, setLoading] = useState(false);
  if (import.meta.env.VITE_APPLE_LOGIN !== 'true') return null;

  const start = async () => {
    setLoading(true);
    try {
      beforeLeave();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'apple',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    } catch (err) {
      onError(err);
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={start}
      disabled={loading}
      className="mt-3 flex w-full items-center justify-center gap-3 rounded-2xl bg-black px-4 py-3.5 text-sm font-medium text-white transition-all active:scale-[0.98] disabled:opacity-50"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M17.05 12.54c-.03-2.85 2.33-4.22 2.43-4.29-1.32-1.94-3.38-2.2-4.12-2.23-1.75-.18-3.42 1.03-4.31 1.03-.89 0-2.26-1.01-3.71-.98-1.91.03-3.67 1.11-4.65 2.82-1.98 3.44-.51 8.53 1.42 11.32.95 1.37 2.07 2.9 3.55 2.85 1.42-.06 1.96-.92 3.68-.92 1.72 0 2.2.92 3.71.89 1.53-.03 2.5-1.39 3.44-2.77 1.08-1.59 1.53-3.13 1.55-3.21-.03-.02-2.98-1.14-3.01-4.51zM14.22 4.17c.78-.95 1.31-2.27 1.17-3.58-1.13.05-2.49.75-3.3 1.7-.72.84-1.36 2.18-1.19 3.47 1.26.1 2.54-.64 3.32-1.59z" />
      </svg>
      Continuer avec Apple
    </button>
  );
};
