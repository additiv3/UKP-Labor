/**
 * Pulspicker-Referenzwerte aus docs/04_formeln.md (rel. Toleranz 1e-3):
 * Referenzeingabe (P_avg = 10 W nach dem Pulspicker, f_rep = 200 kHz) plus Teiler N_PP = 4 → f_eff = 50 kHz.
 */
import { describe, expect, it } from 'vitest';
import { effectiveRepRate, pickerDivider, sourcePowerAtBaseRate, validatePickerDivider } from './pulsepicker';
import { derive, snapshot, type DeriveInput } from './derive';
import { expectRel } from './testUtils';

const J_CM2 = 1e4;

const BASE: DeriveInput = {
  pAvg: 10,
  fRep: 200e3,
  tau: 900e-15,
  lambda: 1030e-9,
  m2: 1.2,
  f: 100e-3,
  wL: 3e-3,
  v: 1,
  hatch: 10e-6,
  fth: 0.2e4,
  delta: 20e-9,
};
const PP: DeriveInput = { ...BASE, ppTeiler: 4 };

describe('Pulspicker – Einzelformeln', () => {
  it('Teiler: ganzzahlig ≥ 2, sonst kein Pulspicker', () => {
    expect(pickerDivider(4)).toBe(4);
    expect(pickerDivider(30)).toBe(30);
    expect(pickerDivider(2.4)).toBe(2);
    expect(pickerDivider(1)).toBeUndefined();
    expect(pickerDivider(0)).toBeUndefined();
    expect(pickerDivider(undefined)).toBeUndefined();
  });
  it('f_eff = f_rep / Teiler (B1-THR-002: 300 kHz / 30 = 10 kHz)', () => {
    expectRel(effectiveRepRate(300e3, 30), 10e3);
    expectRel(effectiveRepRate(200e3, 4), 50e3);
  });
  it('ohne Teiler ist f_eff = f_rep', () => {
    expect(effectiveRepRate(200e3, undefined)).toBe(200e3);
    expect(effectiveRepRate(200e3, 1)).toBe(200e3);
    expect(effectiveRepRate(undefined, 4)).toBeUndefined();
  });
  it('P_grund = E_p · f_rep', () => {
    expectRel(sourcePowerAtBaseRate(200e-6, 200e3), 40);
    expect(sourcePowerAtBaseRate(undefined, 200e3)).toBeUndefined();
  });
  it('Eingabeprüfung', () => {
    expect(validatePickerDivider(undefined)).toBeUndefined();
    expect(validatePickerDivider(1)).toBeUndefined();
    expect(validatePickerDivider(30)).toBeUndefined();
    expect(validatePickerDivider(0)).toMatch(/≥ 1/);
    expect(validatePickerDivider(2.5)).toMatch(/ganzzahlig/);
  });
});

describe('Pulspicker – Referenzwerte über derive()', () => {
  const d = derive(PP);
  it('f_eff = 50 kHz', () => expectRel(d.fEff, 50e3));
  it('E_p = P_avg / f_eff = 200 µJ', () => expectRel(d.ePuls, 200e-6));
  it('P_grund = 40 W (vor dem Pulspicker)', () => expectRel(d.pAvgGrund, 40));
  it('F₀ = 74,031 J/cm² (= 4 · F₀ ohne Pulspicker)', () => expectRel(d.F0! / J_CM2, 74.031));
  it('Δx = v / f_eff = 20 µm', () => expectRel(d.dx, 20e-6));
  it('OL = 0,23748', () => expectRel(d.OL, 0.23748));
  it('N_1D = 1,3114', () => expectRel(d.N1D, 1.3114));
  it('N_2D = 2,7016', () => expectRel(d.N2D, 2.7016));
  it('Pulsenergie eingegeben: P_avg = E_p · f_eff', () => {
    const e = derive({ ...PP, pAvg: undefined, ePuls: 50e-6 });
    expectRel(e.pAvgQuelle, 2.5);
    expectRel(e.pAvgGrund, 10);
  });
  it('Teiler 1 bzw. leer ist identisch zu Formelversion 1.1 (gleiche Werte)', () => {
    const a = snapshot(derive(BASE)).werte;
    const b = snapshot(derive({ ...BASE, ppTeiler: 1 })).werte;
    expect(b).toEqual(a);
    expect(derive(BASE).ppTeiler).toBeUndefined();
    expect(derive(BASE).pAvgGrund).toBeUndefined();
    expectRel(derive(BASE).fEff, 200e3);
  });
  it('mit Burst: Bursts mit f_eff, Sub-Pulse unverändert verteilt', () => {
    const e = derive({ ...PP, burstN: 4, fBurst: 40e6 });
    expectRel(e.ePuls, 200e-6);
    expectRel(e.ePulsSub, 50e-6);
    expectRel(e.dx, 20e-6);
  });
});
