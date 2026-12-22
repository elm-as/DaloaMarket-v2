import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useSupabase } from '../../hooks/useSupabase';
import { supabase } from '../../lib/supabase';

const CONFIRM_WORD = 'SUPPRIMER';

/** Suppression immédiate du compte depuis le site, comme dans l'application. */
export const DeleteAccountNow: React.FC = () => {
  const { user, signOut } = useSupabase();
  const navigate = useNavigate();
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = word.trim().toUpperCase() === CONFIRM_WORD;

  if (!user) {
    return (
      <Link
        to="/login"
        state={{ from: '/supprimer-mon-compte' }}
        className="flex min-h-[48px] items-center justify-center rounded-2xl border border-gray-200 bg-white px-4 text-center text-[15px] font-semibold text-gray-900"
      >
        Me connecter pour supprimer mon compte
      </Link>
    );
  }

  const remove = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      toast.error('Votre compte n’a pas été supprimé. Réessayez, ou écrivez-nous.');
      setBusy(false);
      return;
    }
    await signOut();
    toast.success('Votre compte est supprimé.');
    navigate('/', { replace: true });
  };

  return (
    <div className="rounded-2xl border border-red-200 bg-white p-4">
      <label htmlFor="delete-word" className="block font-semibold text-gray-900">
        Pour supprimer votre compte maintenant, écrivez {CONFIRM_WORD}
      </label>
      <p className="mt-1 text-[13px] text-gray-600">Compte : {user.email}. Cette action est définitive.</p>
      <input
        id="delete-word"
        value={word}
        onChange={(e) => setWord(e.target.value)}
        autoComplete="off"
        className="mt-3 h-12 w-full rounded-xl border border-gray-200 px-3 text-base focus:border-red-400 focus:outline-none"
      />
      <button
        type="button"
        disabled={!ready || busy}
        onClick={remove}
        className="mt-3 h-[54px] w-full rounded-2xl bg-red-600 text-[15px] font-bold text-white disabled:opacity-40"
      >
        {busy ? 'Suppression en cours' : 'Supprimer mon compte'}
      </button>
    </div>
  );
};
