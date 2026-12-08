/**
 * Leistungskurve (Kalibrierung): Stützpunkte Sollwert → gemessene mittlere Leistung P (z. B. Motorspannung → P_avg).
 * Zwischen den Stützpunkten wird linear interpoliert, außerhalb nicht extrapoliert (→ `undefined`).
 * Die Pulsenergie folgt aus E_p = P / f_K mit der Frequenz der Kurve f_K (f_eff des Kalibrierversuchs).
 */
import type { KalibrierPunkt } from '../../data/types';
import { ok, type Num } from './util';

/** Gültige Stützpunkte, nach Sollwert sortiert; doppelte Sollwerte: der erste gilt. */
export function kalibrierPunkte(punkte: readonly KalibrierPunkt[] | undefined): KalibrierPunkt[] {
  const valid = (punkte ?? []).filter((q) => Number.isFinite(q.soll) && Number.isFinite(q.p));
  const sorted = [...valid].sort((a, b) => a.soll - b.soll);
  return sorted.filter((q, i) => i === 0 || q.soll !== sorted[i - 1]!.soll);
}

/** true, wenn die Leistung mit dem Sollwert streng steigt (Voraussetzung für Sollwert aus Leistung). */
export function kurveSteigend(punkte: readonly KalibrierPunkt[]): boolean {
  const k = kalibrierPunkte(punkte);
  return k.length >= 2 && k.every((q, i) => i === 0 || q.p > k[i - 1]!.p);
}

/** Lineare Interpolation y(x) zwischen Stützpunkten (xs aufsteigend); außerhalb → `undefined`. */
export function interpolate(xs: readonly number[], ys: readonly number[], x: Num): Num {
  if (!ok(x) || xs.length < 2 || xs.length !== ys.length) return undefined;
  if (x < xs[0]! || x > xs[xs.length - 1]!) return undefined;
  for (let i = 1; i < xs.length; i++) {
    const x0 = xs[i - 1]!;
    const x1 = xs[i]!;
    if (x <= x1) {
      const y0 = ys[i - 1]!;
      const y1 = ys[i]!;
      return x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return undefined;
}

/** Mittlere Leistung P [W] beim Sollwert. */
export function leistungBeiSoll(punkte: readonly KalibrierPunkt[], soll: Num): Num {
  const k = kalibrierPunkte(punkte);
  return interpolate(
    k.map((q) => q.soll),
    k.map((q) => q.p),
    soll,
  );
}

/** Sollwert für eine mittlere Leistung P [W] (Umkehrung, nur bei steigender Kurve). */
export function sollFuerLeistung(punkte: readonly KalibrierPunkt[], p: Num): Num {
  if (!kurveSteigend(punkte)) return undefined;
  const k = kalibrierPunkte(punkte);
  return interpolate(
    k.map((q) => q.p),
    k.map((q) => q.soll),
    p,
  );
}

/** Sollwert für eine Pulsenergie E_p [J]: P = E_p · f_K, dann Umkehrung der Kurve. */
export function sollFuerPulsenergie(punkte: readonly KalibrierPunkt[], ePuls: Num, fKurve: Num): Num {
  if (!(ok(ePuls) && ok(fKurve))) return undefined;
  return sollFuerLeistung(punkte, ePuls * fKurve);
}

/** Pulsenergie E_p [J] beim Sollwert: E_p = P(Soll) / f_K. */
export function pulsenergieBeiSoll(punkte: readonly KalibrierPunkt[], soll: Num, fKurve: Num): Num {
  const p = leistungBeiSoll(punkte, soll);
  if (p === undefined || !ok(fKurve) || fKurve <= 0) return undefined;
  return p / fKurve;
}

/** Bereich der Kurve: kleinster/größter Sollwert und Leistung (für Hinweise). */
export function kurvenBereich(punkte: readonly KalibrierPunkt[]): { sollMin: number; sollMax: number; pMin: number; pMax: number } | undefined {
  const k = kalibrierPunkte(punkte);
  if (k.length < 2) return undefined;
  return {
    sollMin: k[0]!.soll,
    sollMax: k[k.length - 1]!.soll,
    pMin: Math.min(...k.map((q) => q.p)),
    pMax: Math.max(...k.map((q) => q.p)),
  };
}

/** Relative Abweichung einer Kontrollmessung: P_gemessen / P_erwartet − 1. */
export function abweichung(pGemessen: Num, pErwartet: Num): Num {
  if (!(ok(pGemessen) && ok(pErwartet)) || pErwartet === 0) return undefined;
  return pGemessen / pErwartet - 1;
}
