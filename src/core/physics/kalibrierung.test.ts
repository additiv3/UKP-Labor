import { describe, expect, it } from 'vitest';
import {
  abweichung,
  interpolate,
  kalibrierPunkte,
  kurveSteigend,
  kurvenBereich,
  leistungBeiSoll,
  pulsenergieBeiSoll,
  sollFuerLeistung,
  sollFuerPulsenergie,
} from './kalibrierung';
import { expectRel } from './testUtils';

// Referenzkurve docs/04_formeln.md, Abschnitt Leistungskurve: U = 1/2/3 V → P = 0,1/0,5/1,2 W, f_K = 300 kHz
const KURVE = [
  { soll: 3, p: 1.2 },
  { soll: 1, p: 0.1 },
  { soll: 2, p: 0.5 },
];

describe('Leistungskurve (Kalibrierung)', () => {
  it('Stützpunkte sortiert, ungültige und doppelte entfernt', () => {
    expect(kalibrierPunkte(KURVE).map((q) => q.soll)).toEqual([1, 2, 3]);
    expect(kalibrierPunkte([{ soll: 1, p: 1 }, { soll: 1, p: 2 }, { soll: NaN, p: 1 }])).toEqual([{ soll: 1, p: 1 }]);
    expect(kalibrierPunkte(undefined)).toEqual([]);
  });
  it('lineare Interpolation ohne Extrapolation', () => {
    expect(interpolate([0, 10], [0, 100], 2.5)).toBe(25);
    expect(interpolate([0, 10], [0, 100], 10)).toBe(100);
    expect(interpolate([0, 10], [0, 100], 10.01)).toBeUndefined();
    expect(interpolate([0], [0], 0)).toBeUndefined();
    expectRel(leistungBeiSoll(KURVE, 2.5), 0.85, 1e-9);
    expect(leistungBeiSoll(KURVE, 0.5)).toBeUndefined();
  });
  it('Sollwert aus Leistung bzw. Pulsenergie (P = E_p · f_K)', () => {
    expectRel(sollFuerLeistung(KURVE, 0.6), 2.142857, 1e-6);
    // E_p = 2 µJ bei 300 kHz → 0,6 W → 2,1429 V
    expectRel(sollFuerPulsenergie(KURVE, 2e-6, 300e3), 2.142857, 1e-6);
    // 5 µJ → 1,5 W liegt über der Kurve
    expect(sollFuerPulsenergie(KURVE, 5e-6, 300e3)).toBeUndefined();
    expect(sollFuerPulsenergie(KURVE, 2e-6, undefined)).toBeUndefined();
  });
  it('Pulsenergie beim Sollwert: E_p = P(U) / f_K', () => {
    expectRel(pulsenergieBeiSoll(KURVE, 2.5, 300e3), 2.833333e-6, 1e-6);
    expect(pulsenergieBeiSoll(KURVE, 2.5, 0)).toBeUndefined();
  });
  it('nicht steigende Kurve: keine Umkehrung', () => {
    const krumm = [{ soll: 1, p: 0.5 }, { soll: 2, p: 0.4 }, { soll: 3, p: 1 }];
    expect(kurveSteigend(krumm)).toBe(false);
    expect(sollFuerLeistung(krumm, 0.45)).toBeUndefined();
    expect(kurveSteigend(KURVE)).toBe(true);
  });
  it('Bereich und Abweichung einer Kontrollmessung', () => {
    expect(kurvenBereich(KURVE)).toEqual({ sollMin: 1, sollMax: 3, pMin: 0.1, pMax: 1.2 });
    expect(kurvenBereich([{ soll: 1, p: 1 }])).toBeUndefined();
    expectRel(abweichung(0.63, 0.6), 0.05, 1e-9);
    expect(abweichung(0.6, 0)).toBeUndefined();
  });
});
