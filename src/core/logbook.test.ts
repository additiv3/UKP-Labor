import { describe, expect, it } from 'vitest';
import {
  autoVersuchsId,
  compareByVersuchsId,
  compareExperiments,
  deriveExperiment,
  duplicateExperiment,
  experimentSnapshot,
  formatDateDe,
  matchesFilter,
  nextProbenFeld,
  normalizeProbenFeld,
  offenePlatzhalter,
  parseTags,
  probenFeldHinweis,
  setW0Keine,
  todayIso,
  vorbelegen,
  vorlageEinfuegen,
  w0Vorbelegbar,
} from './logbook';
import { FORMEL_VERSION } from './physics/version';
import type { Experiment } from '../data/types';

const exp = (o: Partial<Experiment> = {}): Experiment => ({
  id: 'u1',
  createdAt: '',
  updatedAt: '',
  deviceId: 'd',
  versuchsId: 'B1-Si-001',
  seriesId: 's1',
  datum: '2026-11-10',
  materialId: 'm1',
  systemId: 'a1',
  params: { pAvg: 10, fRep: 200e3, w0: 13.114e-6, v: 1, hatch: 10e-6, strategie: 'Linien bidirektional' },
  bemerkung: 'Schwelle getroffen',
  tags: ['schwelle', 'si'],
  status: 'durchgefuehrt',
  ...o,
});

describe('Snapshot', () => {
  it('enthält Formelversion und Referenzwerte', () => {
    const s = experimentSnapshot(exp().params);
    expect(s.formelVersion).toBe(FORMEL_VERSION);
    expect(s.werte.ePuls).toBeCloseTo(50e-6, 12);
    expect(s.werte.F0! / 1e4).toBeCloseTo(18.508, 2);
    expect(s.werte.OL).toBeCloseTo(0.80937, 4);
    expect(s.werte.N2D).toBeCloseTo(10.806, 2);
    // keine Materialwerte
    expect(s.werte.D).toBeUndefined();
  });
  it('Fokuslage geht als Defokus ein', () => {
    const zR = 437.15e-6;
    const s = experimentSnapshot({ ePuls: 50e-6, w0: 13.114e-6, m2: 1.2, lambda: 1030e-9, fokuslage: 2 * zR });
    expect(s.werte.F0z! / s.werte.F0!).toBeCloseTo(0.2, 3);
  });
  it('leere Parameter → leerer Snapshot', () => {
    expect(experimentSnapshot({}).werte).toEqual({});
  });
});

describe('Snapshot mit Burst (Formelversion 1.1)', () => {
  it('E_p gilt pro Burst; Sub-Puls-Werte im Snapshot', () => {
    const s = experimentSnapshot({ ...exp().params, burst: { anzahl: 4, freq: 40e6 } });
    expect(s.werte.ePuls).toBeCloseTo(50e-6, 12);
    expect(s.werte.nBurst).toBe(4);
    expect(s.werte.ePulsSub).toBeCloseTo(12.5e-6, 12);
    expect(s.werte.F0Sub! / 1e4).toBeCloseTo(4.627, 2);
    expect(s.werte.dtSub).toBeCloseTo(25e-9, 15);
    expect(s.werte.tBurst).toBeCloseTo(75e-9, 15);
  });
  it('ohne Burst keine Burst-Werte', () => {
    const s = experimentSnapshot({ ...exp().params, burst: { anzahl: 1 } });
    expect(s.werte.nBurst).toBeUndefined();
    expect(s.werte.ePulsSub).toBeUndefined();
  });
});

describe('Duplizieren', () => {
  it('neue ID mit Art, heutiges Datum, Parameter kopiert, Bemerkung und Feld leer', () => {
    const src = exp({ versuchsartId: 'art-abl', probenFeld: 'F03', idFixiert: true, stationId: 'st', strahlengangId: 'sg1' });
    const d = duplicateExperiment(src, {
      // gelöschte und verworfene Versuche stehen mit in der Liste → B1-ABL-003 wird nicht neu vergeben
      existingIds: ['B1-ABL-001', 'B1-ABL-002', 'B1-ABL-003', 'B1-Si-009'],
      seriesCode: 'B1',
      art: { id: 'art-abl', kuerzel: 'ABL' },
      datum: '2026-11-13',
    });
    expect(d.versuchsId).toBe('B1-ABL-004');
    expect(d.versuchsartId).toBe('art-abl');
    expect(d.probenFeld).toBeUndefined();
    expect('idFixiert' in d).toBe(false);
    expect(d).toMatchObject({ stationId: 'st', strahlengangId: 'sg1', sampleId: src.sampleId });
    expect(d.datum).toBe('2026-11-13');
    expect(d.bemerkung).toBeUndefined();
    expect(d.params).toEqual(src.params);
    expect(d.params).not.toBe(src.params);
    expect(d.tags).toEqual(src.tags);
    expect(d.abgeleitet?.werte.ePuls).toBeCloseTo(50e-6, 12);
    expect('id' in d).toBe(false);
  });
});

describe('Filter und Suche', () => {
  const list = [
    exp(),
    exp({ id: 'u2', versuchsId: 'B1-FS-001', materialId: 'm2', datum: '2026-10-01', tags: ['glas'], bemerkung: undefined }),
    exp({ id: 'u3', versuchsId: 'B2-Si-001', seriesId: 's2', systemId: 'a2', status: 'geplant' }),
    exp({ id: 'u4', deleted: true }),
  ];
  const ids = (f: Parameters<typeof matchesFilter>[1]) => list.filter((e) => matchesFilter(e, f)).map((e) => e.id);
  it('nach Reihe, Material, Anlage, Tag, Status', () => {
    expect(ids({})).toEqual(['u1', 'u2', 'u3']);
    expect(ids({ seriesId: 's1' })).toEqual(['u1', 'u2']);
    expect(ids({ materialId: 'm2' })).toEqual(['u2']);
    expect(ids({ systemId: 'a2' })).toEqual(['u3']);
    expect(ids({ tag: 'glas' })).toEqual(['u2']);
    expect(ids({ status: 'geplant' })).toEqual(['u3']);
  });
  it('Zeitraum inklusive', () => {
    expect(ids({ von: '2026-11-10' })).toEqual(['u1', 'u3']);
    expect(ids({ bis: '2026-10-01' })).toEqual(['u2']);
  });
  it('Volltext (alle Wörter, ohne Groß/Klein)', () => {
    expect(ids({ text: 'schwelle' })).toEqual(['u1', 'u3']);
    expect(ids({ text: 'b1 FS' })).toEqual(['u2']);
    expect(ids({ text: 'bidirektional getroffen' })).toEqual(['u1', 'u3']);
    expect(ids({ text: 'nichts' })).toEqual([]);
  });
  it('Sortierung', () => {
    const a = exp({ versuchsId: 'B1-Si-010', datum: '2026-11-10' });
    const b = exp({ versuchsId: 'B1-Si-009', datum: '2026-11-10' });
    expect([b, a].sort(compareByVersuchsId).map((e) => e.versuchsId)).toEqual(['B1-Si-009', 'B1-Si-010']);
    expect([b, a].sort(compareExperiments).map((e) => e.versuchsId)).toEqual(['B1-Si-010', 'B1-Si-009']);
  });
});

describe('Hilfen', () => {
  it('Tags', () => {
    expect(parseTags('#schwelle, si;  glas si')).toEqual(['schwelle', 'si', 'glas']);
    expect(parseTags('  ')).toEqual([]);
  });
  it('Datum', () => {
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(formatDateDe('2026-11-13')).toBe('13.11.2026');
    expect(formatDateDe(undefined)).toBe('–');
  });
});

describe('Versuchs-ID folgt Reihe und Art, solange sie nicht fixiert ist', () => {
  // Backlog 20261125: Neuer Versuch in K mit Standard-Art SPOT → K-SPOT-003; Art auf PWR geändert → K-PWR-001.
  const ids = ['K-SPOT-001', 'K-SPOT-002' /* gelöscht */, 'K-SPOT-003'];
  it('Artwechsel vergibt die nächste Nummer der neuen Art', () => {
    expect(autoVersuchsId({ versuchsId: 'K-SPOT-003' }, { seriesCode: 'K', artKuerzel: 'SPOT' }, { seriesCode: 'K', artKuerzel: 'PWR' }, ids)).toBe('K-PWR-001');
  });
  it('Reihenwechsel vergibt die nächste Nummer in der neuen Reihe', () => {
    expect(autoVersuchsId({ versuchsId: 'K-SPOT-003' }, { seriesCode: 'K', artKuerzel: 'SPOT' }, { seriesCode: 'B1', artKuerzel: 'SPOT' }, [...ids, 'B1-SPOT-004'])).toBe('B1-SPOT-005');
  });
  it('fixierte IDs ändern sich nie', () => {
    expect(autoVersuchsId({ versuchsId: 'K-SPOT-003', idFixiert: true }, { seriesCode: 'K', artKuerzel: 'SPOT' }, { seriesCode: 'K', artKuerzel: 'PWR' }, ids)).toBeUndefined();
  });
  it('alte IDs (vor 0.11) und Versuche ohne bisherige Art bleiben', () => {
    expect(autoVersuchsId({ versuchsId: 'B1-Si-001' }, { seriesCode: 'B1', artKuerzel: 'ABL' }, { seriesCode: 'B1', artKuerzel: 'THR' }, [])).toBeUndefined();
    expect(autoVersuchsId({ versuchsId: 'B1-Si-001' }, { seriesCode: 'B1' }, { seriesCode: 'B1', artKuerzel: 'THR' }, [])).toBeUndefined();
  });
  it('gleiches Präfix oder fehlende Art → keine Änderung', () => {
    expect(autoVersuchsId({ versuchsId: 'K-PWR-001' }, { seriesCode: 'K', artKuerzel: 'PWR' }, { seriesCode: 'K', artKuerzel: 'PWR' }, ids)).toBeUndefined();
    expect(autoVersuchsId({ versuchsId: 'K-PWR-001' }, { seriesCode: 'K', artKuerzel: 'PWR' }, { seriesCode: 'K' }, ids)).toBeUndefined();
  });
  it('Zurückwechseln: die eigene bisherige Nummer wird nicht doppelt vergeben', () => {
    // K-PWR-001 war vorher K-SPOT-003 (existiert nicht mehr), Rückwechsel → nächste freie SPOT-Nummer
    expect(autoVersuchsId({ versuchsId: 'K-PWR-001' }, { seriesCode: 'K', artKuerzel: 'PWR' }, { seriesCode: 'K', artKuerzel: 'SPOT' }, ['K-SPOT-001', 'K-SPOT-002', 'K-PWR-001'])).toBe('K-SPOT-003');
  });
});

describe('Probenfeld', () => {
  it('vereinheitlicht Eingaben (Buchstabe O → 0, Großschreibung)', () => {
    expect(normalizeProbenFeld('FO2')).toBe('F02');
    expect(normalizeProbenFeld('fo2')).toBe('F02');
    expect(normalizeProbenFeld(' f 1O ')).toBe('F10');
    expect(normalizeProbenFeld('F3')).toBe('F3');
    expect(normalizeProbenFeld('F3', true)).toBe('F03');
    expect(normalizeProbenFeld('Rand links')).toBe('RANDLINKS');
    expect(normalizeProbenFeld('  ')).toBeUndefined();
    expect(normalizeProbenFeld(undefined)).toBeUndefined();
  });
  it('prüft das Muster F + zwei Ziffern', () => {
    expect(probenFeldHinweis('F02')).toBeUndefined();
    expect(probenFeldHinweis(undefined)).toBeUndefined();
    expect(probenFeldHinweis('FO2')).toMatch(/zwei Ziffern/);
    expect(probenFeldHinweis('F2')).toMatch(/zwei Ziffern/);
    expect(probenFeldHinweis('F123')).toMatch(/zwei Ziffern/);
  });
  it('schlägt das nächste freie Feld vor', () => {
    expect(nextProbenFeld([])).toBe('F01');
    expect(nextProbenFeld(['F01', 'F03', undefined, 'XY'])).toBe('F04');
    expect(nextProbenFeld(['F09'])).toBe('F10');
  });
});

describe('w₀ bewusst leer lassen', () => {
  const sg = { lambda: 1030e-9, tau: 900e-15, m2: 1.2, w0: 15e-6 };
  it('Strahlengang belegt w₀ vor, wenn die Art w₀ braucht und w₀ leer ist', () => {
    expect(vorbelegen({}, sg, true)).toEqual({ lambda: 1030e-9, tau: 900e-15, m2: 1.2, w0: 15e-6 });
    // vorhandene Werte bleiben
    expect(vorbelegen({ w0: 20e-6, lambda: 515e-9 }, sg, true)).toMatchObject({ w0: 20e-6, lambda: 515e-9 });
  });
  it('Art ohne w₀ (PWR): keine w₀-Vorbelegung, λ/τ/M² schon', () => {
    const p = vorbelegen({}, sg, false);
    expect(p.w0).toBeUndefined();
    expect(p).toMatchObject({ lambda: 1030e-9, tau: 900e-15, m2: 1.2 });
  });
  it('Schalter an: w₀, Quelle und Beleg weg, Quelle „keine“; Strahlengangwechsel überschreibt w₀ nicht', () => {
    const an = setW0Keine({ w0: 15e-6, w0Quelle: 'gemessen', w0Beleg: 'K-SPOT-001', fRep: 200e3 }, true);
    expect(an).toEqual({ w0Quelle: 'keine', fRep: 200e3 });
    expect(vorbelegen(an, sg, true).w0).toBeUndefined();
    expect(w0Vorbelegbar(an, true)).toBe(false);
  });
  it('Schalter aus: Vorbelegung wie bisher', () => {
    const aus = setW0Keine({ w0Quelle: 'keine', fRep: 200e3 }, false, sg.w0);
    expect(aus).toEqual({ w0: 15e-6, fRep: 200e3 });
    expect(setW0Keine({ w0Quelle: 'keine' }, false, undefined)).toEqual({});
    expect(setW0Keine({ w0Quelle: 'keine' }, false, sg.w0, false)).toEqual({});
  });
  it('Quelle „keine“: keine Fluenz-/Kaustikwerte, auch wenn noch ein w₀ gespeichert wäre', () => {
    const s = experimentSnapshot({ ePuls: 50e-6, fRep: 200e3, w0: 13e-6, w0Quelle: 'keine', lambda: 1030e-9 });
    expect(s.werte.ePuls).toBeCloseTo(50e-6, 12);
    expect(s.werte.F0).toBeUndefined();
    expect(s.werte.zR).toBeUndefined();
    expect(s.werte.w0).toBeUndefined();
  });
});

describe('Pulspicker im Versuch', () => {
  it('Snapshot mit f_eff und P_grund; ohne Teiler wie bisher', () => {
    const s = experimentSnapshot({ ...exp().params, fRep: 300e3, pAvg: 0.2, ppTeiler: 30 });
    expect(s.werte.fEff).toBeCloseTo(10e3, 6);
    expect(s.werte.ePuls).toBeCloseTo(20e-6, 12);
    expect(s.werte.pAvgGrund).toBeCloseTo(6, 9);
    expect(experimentSnapshot(exp().params).werte.fEff).toBeUndefined();
  });
});

describe('Duplizieren mit Bezug, Messaufbau und Teilfeldern', () => {
  it('kopiert Bezug, Messung, Teilfelder und Schraffur als eigene Objekte, nicht Tages-Check und Kurve', () => {
    const src = exp({
      versuchsartId: 'a',
      bezug: ['K-PWR-001'],
      messung: { geraet: 'Ophir', ort: 'nach-scanner' },
      params: {
        ...exp().params,
        teilfelder: [{ id: 't1', name: 'A', x: { parameter: 'ePuls', start: 4e-6, schritt: 4e-6, anzahl: 10 } }],
        schraffur: { winkel: 90, richtung: 'uni' },
      },
      tagesCheck: { fokusZ0: 1e-3 },
      kalibrierung: { punkte: [{ soll: 1, p: 1 }] },
    });
    const d = duplicateExperiment(src, { existingIds: [], seriesCode: 'B1', art: { id: 'a', kuerzel: 'THR' } });
    expect(d.bezug).toEqual(['K-PWR-001']);
    expect(d.bezug).not.toBe(src.bezug);
    expect(d.messung).toEqual(src.messung);
    expect(d.messung).not.toBe(src.messung);
    expect(d.params.teilfelder).toEqual(src.params.teilfelder);
    expect(d.params.teilfelder).not.toBe(src.params.teilfelder);
    expect(d.params.schraffur).toEqual(src.params.schraffur);
    expect('tagesCheck' in d).toBe(false);
    expect('kalibrierung' in d).toBe(false);
    const ohne = duplicateExperiment(exp({ versuchsartId: 'a' }), { existingIds: [], seriesCode: 'B1', art: { id: 'a', kuerzel: 'THR' } });
    expect('bezug' in ohne).toBe(false);
    expect('messung' in ohne).toBe(false);
  });
});

describe('Filter nach Art und erweiterte Suche', () => {
  const list = [
    exp({ id: 'a', versuchsartId: 'thr', bezug: ['K-PWR-001'], probenFeld: 'F07' }),
    exp({ id: 'b', versuchsartId: 'pwr', messung: { datei: 'leistungskurve_2611.csv' } }),
  ];
  const ids = (f: Parameters<typeof matchesFilter>[1]) => list.filter((e) => matchesFilter(e, f)).map((e) => e.id);
  it('Art', () => expect(ids({ versuchsartId: 'pwr' })).toEqual(['b']));
  it('Bezug, Probenfeld, Kurvendatei', () => {
    expect(ids({ text: 'k-pwr-001' })).toEqual(['a']);
    expect(ids({ text: 'f07' })).toEqual(['a']);
    expect(ids({ text: 'leistungskurve' })).toEqual(['b']);
  });
});

describe('Platzhalter aus der Vorlage', () => {
  it('erkennt offene Platzhalter, ohne Doppelte, nicht bei Vergleichen', () => {
    expect(offenePlatzhalter('Spannung <Motorspannung> V, Datei <Ordner/Datei>, nochmal <Motorspannung>')).toEqual(['<Motorspannung>', '<Ordner/Datei>']);
    expect(offenePlatzhalter('E < 5 µJ > 3')).toEqual([]);
    expect(offenePlatzhalter('<a\nb>')).toEqual([]);
    expect(offenePlatzhalter('<x>')).toEqual(['<x>']);
    expect(offenePlatzhalter(undefined)).toEqual([]);
    expect(offenePlatzhalter(`<${'x'.repeat(41)}>`)).toEqual([]);
  });
  it('Vorlage einfügen hängt an', () => {
    expect(vorlageEinfuegen(undefined, 'Ziel: <Ziel>')).toBe('Ziel: <Ziel>');
    expect(vorlageEinfuegen('Rand ok\n', 'Ziel: <Ziel>')).toBe('Rand ok\n\nZiel: <Ziel>');
  });
  it('Filter „offen“ und Suche über Teilfelder, Schraffur, Tages-Check', () => {
    const list = [
      exp({ id: 'a', bemerkung: 'Preset: <Preset>' }),
      exp({ id: 'b', params: { teilfelder: [{ id: 't1', name: 'D1', notiz: 'Referenz' }], schraffur: { skywriting: 'Modus 2' } } }),
      exp({ id: 'c', tagesCheck: { marken: 'L-Linien', fokusNotiz: 'Linienraster' }, kalibrierung: { punkte: [], gueltig: 'Preset 80 W' } }),
    ];
    const ids = (f: Parameters<typeof matchesFilter>[1]) => list.filter((e) => matchesFilter(e, f)).map((e) => e.id);
    expect(ids({ offen: true })).toEqual(['a']);
    expect(ids({ text: 'd1' })).toEqual(['b']);
    expect(ids({ text: 'referenz' })).toEqual(['b']);
    expect(ids({ text: 'modus' })).toEqual(['b']);
    expect(ids({ text: 'l-linien' })).toEqual(['c']);
    expect(ids({ text: 'linienraster' })).toEqual(['c']);
    expect(ids({ text: '80 w' })).toEqual(['c']);
  });
  it('Wärmewerte nur mit κ, Snapshot unverändert', () => {
    const p = exp().params;
    expect(deriveExperiment(p).lthPeriode).toBeUndefined();
    expect(deriveExperiment(p, 8.36e-7).lthPeriode).toBeDefined();
    expect(Object.keys(experimentSnapshot(p).werte)).not.toContain('lthPeriode');
    expect(Object.keys(experimentSnapshot(p).werte)).not.toContain('tPeriode');
  });
});
