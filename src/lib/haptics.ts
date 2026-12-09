// Vibrations courtes pour le PWA (API Vibration du navigateur).
// Fonctionne sur Chrome Android ; sans effet sur iPhone et sur ordinateur.
// Règle : léger pour les gestes fréquents, plus marqué pour ce qui compte.

const PATTERNS = {
  light: 10,
  medium: 20,
  success: [12, 60, 24],
  error: [30, 50, 30],
} as const;

export type HapticKind = keyof typeof PATTERNS;

export function haptic(kind: HapticKind = 'light'): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(PATTERNS[kind] as number | number[]);
  } catch {
    // Certains navigateurs bloquent la vibration sans geste de l'utilisateur.
  }
}
