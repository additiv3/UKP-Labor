import { describe, expect, it } from 'vitest';
import type { ExperimentParams, Teilfeld } from '../data/types';
import {
  PLAN_COLUMNS,
  PLAN_MAX,
  buildPlanCsv,
  cleanSchraffur,
  cleanTeilfeld,
  naechsterName,
  neueTeilfeldId,
  objektZeit,
  planDateiname,
  planZeit,
  punktParams,
  schraffurText,
  teilfeldPlan,
  teilfeldText,
  teilfelderPunkte,
  teilfelderText,
  versuchsPlan,
} from './teilfelder';
import { derive } from './physics/derive';
import { expectRel } from './physics/testUtils';

// Referenz B2-ABL-001, Teilfeld D1 (docs/04_formeln.md, Parameterplan): w₀ 7,73 µm, f 300 kHz, Quadrat 0,4 mm, N_ü = 5,
// x = E_p 4/8 µJ, y = Δx = h 2/4 µm (v folgt aus Δx · f).
const BASE: ExperimentParams = { lambda: 1030e-9, tau: 290e-15, fRep: 300e3, w0: 7.73e-6, pAvg: 3, v: 1 };
const D1: Teilfeld = {
  id: 't1',
  name: 'D1',
  objekt: 'flaeche',
  objektGroesse: 0.4e-3,
  fest: { ueberfahrten: 5 },
  x: { parameter: 'ePuls', werte: [4e-6, 8e-6], abstand: 0.6e-3 },
  y: { parameter: 'pulsabstandHatch', werte: [2e-6, 4e-6], abstand: 0.6e-3 },
  x0: 1e-3,
  y0: -1e-3,
};
// Einzelkrater mit Pulspicker (f_eff = 10 kHz), N = 1/2/5, 2 Wiederholungen, 2 Kopien
const A: Teilfeld = {
  id: 't2',
  name: 'A',
  objekt: 'punkt',
  x: { parameter: 'nPulse', werte: [1, 2, 5], abstand: 0.1e-3 },
  y: { parameter: 'wiederholung', anzahl: 2 },
  kopien: 2,
  kopienAbstand: 5e-3,
};

describe('Parameter eines Rasterpunkts', () => {
  it('E_p ersetzt P_avg, Pulsabstand bestimmt v = Δx · f_eff', () => {
    const p = punktParams(BASE, D1.fest, [
      ['ePuls', 4e-6],
      ['pulsabstandHatch', 2e-6],
    ]);
    expect(p.pAvg).toBeUndefined();
    expect(p.ePuls).toBe(4e-6);
    expect(p.pulsabstand).toBe(2e-6);
    expect(p.hatch).toBe(2e-6);
    expect(p.v).toBe(0.6);
    expect(p.ueberfahrten).toBe(5);
    expect('teilfelder' in p).toBe(false);
  });
  it('gesetztes v entfernt einen Pulsabstand der Grundeinstellung; feste Werte vor Achsen', () => {
    const mitV = punktParams({ ...BASE, pulsabstand: 2e-6 }, undefined, [['v', 1.2]]);
    expect(mitV.v).toBe(1.2);
    expect(mitV.pulsabstand).toBeUndefined();
    expect(punktParams({ ...BASE, pulsabstand: 2e-6 }, undefined, [['ePuls', 1e-6]]).pulsabstand).toBe(2e-6);
    const p = punktParams(BASE, { pAvg: 2 }, [['ePuls', 5e-6]]);
    expect(p).toMatchObject({ ePuls: 5e-6 });
    expect(p.pAvg).toBeUndefined();
    // Pulspicker: v = Δx · f_rep / Teiler
    expect(punktParams({ fRep: 300e3, ppTeiler: 30 }, undefined, [['pulsabstand', 10e-6]]).v).toBeCloseTo(0.1, 12);
    // Wiederholung und sonstige Größe ändern keine Parameter
    expect(punktParams(BASE, undefined, [['wiederholung', 3], ['sonstig', 7]])).toEqual(BASE);
  });
  it('Netto-Zeit je Objekt', () => {
    const p = { fRep: 300e3, ppTeiler: 30, nPulse: 5, v: 0.5, ueberfahrten: 3, hatch: 2e-6 };
    const d = derive({ fRep: 300e3, ppTeiler: 30 });
    expectRel(objektZeit('punkt', undefined, p, d), 3 * 5 / 10e3, 1e-12);
    expectRel(objektZeit('linie', 2e-3, p, d), (3 * 2e-3) / 0.5, 1e-12);
    expectRel(objektZeit('flaeche', 0.4e-3, p, d), (3 * 0.16e-6) / (0.5 * 2e-6), 1e-12);
    expect(objektZeit('linie', undefined, p, d)).toBeUndefined();
    expect(objektZeit(undefined, 1e-3, p, d)).toBeUndefined();
  });
});

describe('Parameterplan', () => {
  it('B2-ABL-001 D1: F₀, v, OL, N₂D, Zeit (Referenz)', () => {
    const plan = teilfeldPlan(BASE, D1, 0);
    expect(plan.map((z) => z.objekt)).toEqual(['D1-Z1-S01', 'D1-Z1-S02', 'D1-Z2-S01', 'D1-Z2-S02']);
    const z1 = plan[0]!;
    expectRel(z1.d.F0! * 1e-4, 4.261683, 1e-6);
    expect(z1.params.v).toBe(0.6);
    expectRel(z1.d.OL, 0.8706339, 1e-6);
    expectRel(z1.d.N2D, 46.92982, 1e-6);
    expectRel(z1.t, 0.6666667, 1e-6);
    expect([z1.x, z1.y, z1.wx, z1.wy]).toEqual([1e-3, -1e-3, 4e-6, 2e-6]);
    const z4 = plan[3]!;
    expectRel(z4.d.F0! * 1e-4, 8.523366, 1e-6);
    expect(z4.params.v).toBe(1.2);
    expectRel(z4.d.OL, 0.7412678, 1e-6);
    expectRel(z4.d.N2D, 11.73245, 1e-6);
    expectRel(z4.t, 0.1666667, 1e-6);
    expect(z4.x).toBeCloseTo(1.6e-3, 15);
    expect(z4.y).toBeCloseTo(-1.6e-3, 15);
    expectRel(planZeit(plan).t, 2 * (0.6666667 + 0.1666667), 1e-6);
  });
  it('Kopien, Wiederholung, Lage nur mit Abstand, Sollwert aus der Kurve', () => {
    const plan = teilfeldPlan({ fRep: 300e3, ppTeiler: 30, ePuls: 2e-6 }, A, 1, { soll: (e) => (e === undefined ? undefined : e * 1e6) });
    expect(plan).toHaveLength(12);
    expect(plan[0]!.objekt).toBe('A-K1-Z1-S01');
    const last = plan[11]!;
    expect(last.objekt).toBe('A-K2-Z2-S03');
    expect(last.params.nPulse).toBe(5);
    expect(last.wy).toBeUndefined();
    expect(last.x).toBeCloseTo(5.2e-3, 15);
    // y-Achse ohne Abstand: ab der zweiten Zeile keine Lage
    expect(last.y).toBeUndefined();
    expect(plan[0]!.y).toBe(0);
    expectRel(last.t, 5 / 10e3, 1e-12);
    expect(last.soll).toBeCloseTo(2, 12);
  });
  it('Versuch mit mehreren Teilfeldern; Obergrenze', () => {
    const { zeilen, abgeschnitten } = versuchsPlan({ ...BASE, teilfelder: [D1, A] });
    expect(zeilen).toHaveLength(16);
    expect(abgeschnitten).toBe(false);
    expect(zeilen[4]!.feld).toBe('A');
    const gross: Teilfeld = { id: 't1', x: { parameter: 'wiederholung', anzahl: 100 }, y: { parameter: 'wiederholung', anzahl: 60 } };
    const r = versuchsPlan({ teilfelder: [gross] });
    expect(r.zeilen).toHaveLength(PLAN_MAX);
    expect(r.abgeschnitten).toBe(true);
    expect(versuchsPlan({}).zeilen).toEqual([]);
  });
  it('Plan-CSV und Dateiname', () => {
    const csv = buildPlanCsv('B2-ABL-001', teilfeldPlan(BASE, D1, 0, { soll: () => 2.5 }), 'V');
    expect(csv.startsWith('﻿')).toBe(true);
    const [head, row] = csv.slice(1).split('\r\n');
    expect(head).toBe(PLAN_COLUMNS.join(';'));
    const cell = (c: string) => row!.split(';')[head!.split(';').indexOf(c)];
    expect(row!.startsWith('B2-ABL-001;D1-Z1-S01;D1;1;1;1;1;-1;4;1.2;')).toBe(true);
    expect(cell('v_mm_s')).toBe('600');
    expect(cell('pulsabstand_um')).toBe('2');
    expect(cell('hatch_um')).toBe('2');
    expect(Number(cell('F0_J_cm2'))).toBeCloseTo(4.2617, 4);
    expect(Number(cell('OL'))).toBeCloseTo(0.87063, 5);
    expect(Number(cell('t_netto_s'))).toBeCloseTo(0.666667, 6);
    expect(cell('sollwert')).toBe('2.5');
    expect(cell('soll_einheit')).toBe('V');
    expect(planDateiname('B2-ABL-001', new Date(2026, 11, 8))).toBe('20261208_B2-ABL-001_tabelle_parameter.csv');
  });
});

describe('Teilfelder: Namen, Bereinigung, Texte', () => {
  it('Namen und IDs', () => {
    expect(naechsterName([])).toBe('A');
    expect(naechsterName([{ name: 'A' }])).toBe('B');
    expect(naechsterName([{ name: 'D1' }, {}])).toBe('D2');
    expect(naechsterName([{ name: 'Z' }])).toBe('Z2');
    expect(neueTeilfeldId([{ id: 't1' }, { id: 't3' }])).toBe('t4');
    expect(neueTeilfeldId([])).toBe('t1');
  });
  it('leere Angaben werden nicht gespeichert', () => {
    expect(cleanTeilfeld({ id: 't1', name: ' ', fest: { ePuls: undefined }, x: { parameter: undefined, werte: [] }, notiz: '' })).toEqual({ id: 't1' });
    expect(cleanTeilfeld(D1)).toEqual(D1);
  });
  it('Kurztexte und Punktzahl', () => {
    expect(teilfeldText(D1, 0)).toBe(
      'D1: Quadrat (Fläche) 400 µm · N_ü 5 · x: E_p 4 µJ / 8 µJ (2×), Abstand 600 µm · y: Δx = h 2 µm / 4 µm (2×), Abstand 600 µm · 4 Punkte',
    );
    expect(teilfeldText({ id: 't9' }, 2)).toBe('T3: –');
    expect(teilfelderText([D1, A])?.split(' | ')).toHaveLength(2);
    expect(teilfelderText([])).toBeUndefined();
    expect(teilfelderPunkte([D1, A])).toBe(16);
    expect(teilfelderPunkte(undefined)).toBeUndefined();
  });
  it('Schraffur', () => {
    expect(schraffurText({ winkel: 0, richtung: 'bi', winkelversatz: 90, fuellung: 'kontur', skywriting: ' Modus 2 ', sonstiges: 'Diffusionsfaktor 1' })).toBe(
      '0°, bidirektional (Mäander), Versatz 90° je Überfahrt, nur Kontur, Skywriting Modus 2, Diffusionsfaktor 1',
    );
    expect(schraffurText({ winkelversatz: 0 })).toBeUndefined();
    expect(cleanSchraffur({ skywriting: '', winkel: undefined })).toBeUndefined();
    expect(cleanSchraffur({ winkel: 45, sonstiges: '' })).toEqual({ winkel: 45 });
  });
});
