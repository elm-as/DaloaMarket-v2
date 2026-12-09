// Période des fêtes : du 15 décembre au 6 janvier inclus.
// Les touches festives s'activent et disparaissent toutes seules, sans redéploiement.
export function isFestiveSeason(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0 = janvier, 11 = décembre
  const day = date.getDate();
  return (month === 11 && day >= 15) || (month === 0 && day <= 6);
}

/** Message de fête adapté au jour : Noël jusqu'au 26 décembre, puis bonne année. */
export function festiveGreeting(date: Date = new Date()): string {
  const beforeNewYear = date.getMonth() === 11 && date.getDate() <= 26;
  return beforeNewYear ? 'Joyeux Noël' : 'Bonne année';
}
