import { describe, expect, it } from 'vitest';
import type { Experiment } from '../data/types';
import { alleKurven, erwarteteLeistung, frequenzWeichtAb, kalibrierungText, kontrolleText, kurveAusVersuch, kurveFuerVersuch, sollwert } from './leistungskurve';
import { expectRel } from './physics/testUtils';

const exp = (o: Partial<Experiment>): Experiment => ({
  id: 'x',
  createdAt: '',
  updatedAt: '',
  deviceId: 'd',
  versuchsId: 'X',
  seriesId: 's',
  datum: '2026-12-01',
  params: {},
  tags: [],
  status: 'durchgefuehrt',
  ...o,
});
const PUNKTE = [
  { soll: 1, p: 0.1 },
  { soll: 2, p: 0.5 },
  { soll: 3, p: 1.2 },
];
const pwr = exp({ id: 'p1', versuchsId: 'K-PWR-001', params: { fRep: 300e3 }, kalibrierung: { einheit: 'V', punkte: PUNKTE, gueltig: 'Preset 80 W' } });
const pwrAlt = exp({ id: 'p0', versuchsId: 'K-PWR-000', datum: '2026-11-01', params: { fRep: 300e3, ppTeiler: 30 }, kalibrierung: { punkte: PUNKTE } });
const leer = exp({ id: 'p2', versuchsId: 'K-PWR-002', kalibrierung: { punkte: [{ soll: 1, p: 1 }] } });
const geloescht = exp({ id: 'p3', versuchsId: 'K-PWR-003', deleted: true, kalibrierung: { punkte: PUNKTE } });

describe('Leistungskurve über den Bezug', () => {
  it('erste Kurve unter den Bezügen; zu wenige Punkte und gelöschte zählen nicht', () => {
    const alle = [pwr, pwrAlt, leer, geloescht];
    expect(kurveFuerVersuch({ bezug: ['K-SPOT-001', 'K-PWR-002', 'K-PWR-001'] }, alle)?.versuch.id).toBe('p1');
    expect(kurveFuerVersuch({ bezug: ['K-PWR-003'] }, alle)).toBeUndefined();
    expect(kurveFuerVersuch({}, alle)).toBeUndefined();
    expect(kurveAusVersuch(leer)).toBeUndefined();
    expect(alleKurven(alle).map((k) => k.versuch.id)).toEqual(['p1', 'p0']);
  });
  it('Frequenz der Kurve = f_eff des Kalibrierversuchs; Sollwert für E_p', () => {
    const k = kurveAusVersuch(pwr)!;
    expect(k.fKurve).toBe(300e3);
    expect(kurveAusVersuch(pwrAlt)!.fKurve).toBe(10e3);
    expectRel(sollwert(k, 2e-6), 2.142857, 1e-6);
    expect(sollwert(undefined, 2e-6)).toBeUndefined();
    expect(frequenzWeichtAb(k, 300e3)).toBe(false);
    expect(frequenzWeichtAb(k, 10e3)).toBe(true);
    expect(frequenzWeichtAb(k, undefined)).toBe(false);
    expectRel(erwarteteLeistung(k, 1.5), 0.3, 1e-9);
  });
  it('Texte für CSV und Druck', () => {
    expect(kalibrierungText(pwr.kalibrierung)).toBe('3 Punkte, 1 … 3 V → 100 mW … 1,2 W (Preset 80 W)');
    expect(kalibrierungText({ punkte: [] })).toBeUndefined();
    expect(kontrolleText([{ ePuls: 2e-6, soll: 1.5, pGemessen: 0.31 }, {}], 'V')).toBe('E_p 2 µJ, Soll 1,5 V, P 310 mW');
    expect(kontrolleText([], 'V')).toBeUndefined();
  });
});
