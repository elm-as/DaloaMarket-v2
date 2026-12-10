// Période des fêtes : du 1er décembre au 10 janvier inclus.
// Les touches festives (guirlande, carte de vœux, petit sapin) s'activent et
// disparaissent toutes seules, sans redéploiement, et reviennent l'année suivante.
export function isFestiveSeason(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0 = janvier, 11 = décembre
  const day = date.getDate();
  return month === 11 || (month === 0 && day <= 10);
}

/** 'noel' jusqu'au 26 décembre, puis 'nouvel-an'. null hors saison. */
export type FestivePhase = 'noel' | 'nouvel-an';
export function festivePhase(date: Date = new Date()): FestivePhase | null {
  if (!isFestiveSeason(date)) return null;
  return date.getMonth() === 11 && date.getDate() <= 26 ? 'noel' : 'nouvel-an';
}

/** L'année qu'on souhaite : en décembre, la suivante ; en janvier, celle qui commence. */
export function festiveYear(date: Date = new Date()): number {
  return date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();
}

/** Message de fête adapté au jour : « Joyeux Noël » puis « Bonne année 2027 ». */
export function festiveGreeting(date: Date = new Date()): string {
  return festivePhase(date) === 'noel' ? 'Joyeux Noël' : `Bonne année ${festiveYear(date)}`;
}

/** Clé de saison (ex. « noel-2027 ») pour ne plus montrer une carte fermée. */
export function festiveKey(date: Date = new Date()): string {
  return `${festivePhase(date) ?? 'hors'}-${festiveYear(date)}`;
}
