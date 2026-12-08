/**
 * Plausibilitätsprüfungen für Eingaben, bei denen Einheitenfehler typisch sind. Reine Funktionen, Werte in SI.
 */

/** Untergrenze einer Probendicke (10 µm); darunter ist fast sicher die Einheit falsch (µm statt mm). */
export const DICKE_MIN = 10e-6;
/** Obergrenze einer Probendicke (100 mm). */
export const DICKE_MAX = 0.1;

/** Warnung bei unplausibler Probendicke (m), sonst `undefined`. */
export function dickeWarnung(dicke: number | undefined): string | undefined {
  if (dicke === undefined) return undefined;
  if (dicke <= 0) return 'Dicke muss größer als 0 sein';
  if (dicke < DICKE_MIN) return 'Unter 10 µm – Einheit prüfen (mm statt µm?)';
  if (dicke > DICKE_MAX) return 'Über 100 mm – Einheit prüfen';
  return undefined;
}
