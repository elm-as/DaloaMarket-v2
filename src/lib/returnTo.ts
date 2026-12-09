/**
 * Où renvoyer l'utilisateur après connexion ou inscription.
 *
 * La connexion n'est qu'une étape au milieu d'une action (commander, écrire à
 * un vendeur, publier) : on revient là où il était, pas sur l'accueil. Google
 * fait quitter le site, donc la destination est aussi gardée en sessionStorage.
 */
const KEY = 'dm_return_to';

type FromState = { from?: string | { pathname?: string; search?: string } } | null | undefined;

function safePath(p: unknown): string | null {
  if (typeof p !== 'string') return null;
  // Chemin interne uniquement : pas de //domaine ni de pages d'auth en boucle.
  if (!p.startsWith('/') || p.startsWith('//')) return null;
  if (/^\/(login|register)\b/.test(p)) return null;
  return p;
}

/** Destination lue dans l'état de navigation (`state.from`) ou `?next=`. */
export function readReturnTo(state: unknown, search: string): string | null {
  const from = (state as FromState)?.from;
  const fromPath = typeof from === 'string' ? from : from?.pathname ? `${from.pathname}${from.search || ''}` : null;
  return safePath(fromPath) || safePath(new URLSearchParams(search).get('next'));
}

export function rememberReturnTo(path: string | null) {
  const p = safePath(path);
  try {
    if (p) sessionStorage.setItem(KEY, p);
  } catch {
    // stockage indisponible (navigation privée) : on retombera sur l'accueil
  }
}

/** Lit puis efface la destination gardée avant un départ vers Google. */
export function consumeReturnTo(): string | null {
  try {
    const p = safePath(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
    return p;
  } catch {
    return null;
  }
}
