import { describe, expect, it } from 'vitest';
import { cleanRaster, rasterAchseText, rasterEnde, rasterPunkte, rasterText, rasterWerte } from './raster';
import type { Raster } from '../data/types';

// Beispiel B1-THR-001 aus dem Backlog: x = E 4…40 µJ (Δ4, 10×), y = Wiederholung (5×), Pitch 100 µm
const thr: Raster = {
  x: { parameter: 'ePuls', start: 4e-6, schritt: 4e-6, anzahl: 10, abstand: 100e-6 },
  y: { parameter: 'wiederholung', anzahl: 5, abstand: 100e-6 },
  kopien: 1,
};

describe('Raster', () => {
  it('Endwert und Werteliste', () => {
    expect(rasterEnde(thr.x!)).toBeCloseTo(40e-6, 15);
    expect(rasterWerte(thr.x!)).toHaveLength(10);
    expect(rasterWerte(thr.x!)[2]).toBe(12e-6);
    expect(rasterEnde({ start: 1 })).toBeUndefined();
    expect(rasterWerte({ start: 1, anzahl: 3 })).toEqual([]);
    // absteigend
    expect(rasterWerte({ start: 3, schritt: -1, anzahl: 3 })).toEqual([3, 2, 1]);
  });
  it('Punktzahl = n_x · n_y · Kopien', () => {
    expect(rasterPunkte(thr)).toBe(50);
    expect(rasterPunkte({ ...thr, kopien: 3 })).toBe(150);
    expect(rasterPunkte({ x: { parameter: 'nPulse', start: 1, schritt: 1, anzahl: 4 } })).toBe(4);
    expect(rasterPunkte({})).toBeUndefined();
    expect(rasterPunkte(undefined)).toBeUndefined();
  });
  it('Kurztext', () => {
    expect(rasterAchseText(thr.x!)).toBe('E_p 4 µJ … 40 µJ (Δ 4 µJ, 10×), Abstand 100 µm');
    expect(rasterAchseText(thr.y!)).toBe('Wdh. 5×, Abstand 100 µm');
    expect(rasterText(thr)).toBe('x: E_p 4 µJ … 40 µJ (Δ 4 µJ, 10×), Abstand 100 µm · y: Wdh. 5×, Abstand 100 µm · 50 Punkte');
    expect(rasterAchseText({ parameter: 'sonstig', name: 'Spirale', start: 1, schritt: 1, anzahl: 3 })).toBe('Spirale 1 … 3 (Δ 1, 3×)');
    expect(rasterAchseText({ parameter: 'transmission', start: 0.1, schritt: 0.1, anzahl: 5 })).toBe('T 10 % … 50 % (Δ 10 %, 5×)');
    expect(rasterText({ x: { parameter: 'nPulse', start: 1, schritt: 1, anzahl: 4 }, kopien: 2 })).toBe('x: N 1 … 4 (Δ 1, 4×) · 2 Kopien · 8 Punkte');
    expect(rasterText({})).toBeUndefined();
  });
  it('leere Achsen werden nicht gespeichert', () => {
    expect(cleanRaster({ x: { parameter: undefined, start: undefined }, y: {} })).toBeUndefined();
    expect(cleanRaster({ x: { parameter: 'ePuls', start: undefined }, kopien: undefined })).toEqual({ x: { parameter: 'ePuls' } });
  });
});

describe('Raster mit Werteliste (ab Schema 5)', () => {
  const liste = { parameter: 'nPulse' as const, werte: [1, 2, 5, 10], abstand: 50e-6 };
  it('Liste hat Vorrang vor Start/Δ/Anzahl', () => {
    expect(rasterWerte({ ...liste, start: 1, schritt: 1, anzahl: 2 })).toEqual([1, 2, 5, 10]);
    expect(rasterEnde(liste)).toBe(10);
    expect(rasterPunkte({ x: liste, y: { parameter: 'wiederholung', anzahl: 3 } })).toBe(12);
    expect(rasterAchseText(liste)).toBe('N 1 / 2 / 5 / 10 (4×), Abstand 50 µm');
  });
  it('leere Liste zählt nicht', () => {
    expect(cleanRaster({ x: { werte: [] } })).toBeUndefined();
    expect(rasterWerte({ werte: [], start: 1, schritt: 1, anzahl: 2 })).toEqual([1, 2]);
  });
  it('neue Größen: Überfahrten, Pulsabstand, Hatch, Δx = h', () => {
    expect(rasterAchseText({ parameter: 'pulsabstandHatch', start: 2e-6, schritt: 2e-6, anzahl: 3 })).toBe('Δx = h 2 µm … 6 µm (Δ 2 µm, 3×)');
    expect(rasterAchseText({ parameter: 'ueberfahrten', werte: [1, 5] })).toBe('N_ü 1 / 5 (2×)');
  });
});
