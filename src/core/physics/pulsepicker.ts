/**
 * Pulspicker: Die Quelle läuft mit der Grundfrequenz f_rep, der Pulspicker lässt nur jeden N_PP-ten Puls (bzw. Burst)
 * durch. Die Pulsenergie bleibt die der Grundfrequenz; Ausgangsleistung, Pulsabstand und Pulse pro Ort folgen aus
 * f_eff = f_rep / N_PP. Grenzwerte der Quelle (f_rep,min/max) gelten für f_rep.
 */
import { ok, div, finite, type Num } from './util';

/** Gültiger Pulspicker-Teiler (ganzzahlig ≥ 2) oder `undefined` (= kein Pulspicker, Teiler 1). */
export function pickerDivider(n: Num): number | undefined {
  if (!ok(n)) return undefined;
  const r = Math.round(n);
  return r >= 2 ? r : undefined;
}

/** Effektive Repetitionsrate f_eff = f_rep / N_PP  [Hz]; ohne Teiler = f_rep. */
export function effectiveRepRate(fRep: Num, teiler: Num): Num {
  const n = pickerDivider(teiler);
  return n === undefined ? (ok(fRep) ? fRep : undefined) : div(fRep, n);
}

/** Leistung der Quelle bei Grundfrequenz P_grund = E_p · f_rep  [W] (vor dem Pulspicker; Vergleich mit P_max). */
export function sourcePowerAtBaseRate(ePuls: Num, fRep: Num): Num {
  if (!(ok(ePuls) && ok(fRep))) return undefined;
  return finite(ePuls * fRep);
}

/** Prüft die Eingabe des Teilers: Fehlertext bei nicht ganzzahlig oder < 1, sonst `undefined`. */
export function validatePickerDivider(n: Num): string | undefined {
  if (n === undefined) return undefined;
  if (!Number.isFinite(n) || n < 1) return 'Teiler muss ≥ 1 sein';
  if (!Number.isInteger(n)) return 'Teiler muss ganzzahlig sein';
  return undefined;
}
