import { describe, expect, it } from 'vitest';
import {
  assignProbenIds,
  migrateComponentV1toV2,
  migrateExperimentV4toV5,
  migrateVersuchsartV3toV4,
  migrateVersuchsartV4toV5,
  upgradeRecord,
} from './migrate';
import { SEED_VORLAGEN } from '../../data/seed';
import { parseExport } from './schema';

const ts = '2026-11-10T10:00:00.000Z';
const v1Laser = () => ({
  id: '11111111-1111-4111-8111-111111111111',
  createdAt: ts,
  updatedAt: ts,
  deviceId: 'd',
  systemId: 's',
  typ: 'laserquelle',
  name: 'Laser',
  params: { wellenlaengen: [1030e-9, 515e-9], pMax: 10 },
});

describe('Migration Schema 1 → 2', () => {
  it('wandelt Wellenlängen-Zahlen in Objekte mit stabilen IDs, ohne Zeitstempel zu ändern', () => {
    const c: Record<string, unknown> = v1Laser();
    expect(migrateComponentV1toV2(c)).toBe(true);
    expect(c.params).toEqual({
      wellenlaengen: [
        { id: 'w1', lambda: 1030e-9 },
        { id: 'w2', lambda: 515e-9 },
      ],
      pMax: 10,
    });
    expect(c.updatedAt).toBe(ts);
  });

  it('ist idempotent und lässt andere Typen unverändert', () => {
    const c: Record<string, unknown> = v1Laser();
    migrateComponentV1toV2(c);
    const once = structuredClone(c);
    expect(migrateComponentV1toV2(c)).toBe(false);
    expect(c).toEqual(once);
    const optik = { typ: 'optik', params: { brennweite: 0.1 } };
    expect(migrateComponentV1toV2(optik)).toBe(false);
    expect(optik).toEqual({ typ: 'optik', params: { brennweite: 0.1 } });
  });

  it('fehlende Wellenlängenliste wird zur leeren Liste', () => {
    const c: Record<string, unknown> = { typ: 'laserquelle', params: {} };
    expect(migrateComponentV1toV2(c)).toBe(true);
    expect(c.params).toEqual({ wellenlaengen: [] });
  });

  it('upgradeRecord wirkt nur auf Komponenten und nur aus Schema < 2', () => {
    const c = v1Laser();
    expect((upgradeRecord('components', structuredClone(c), 2) as typeof c).params.wellenlaengen).toEqual([1030e-9, 515e-9]);
    expect((upgradeRecord('systems', structuredClone(c), 1) as typeof c).params.wellenlaengen).toEqual([1030e-9, 515e-9]);
    expect(upgradeRecord('components', null, 1)).toBeNull();
  });
});

describe('Import älterer Exportdateien', () => {
  const file = (schemaVersion: number, components: unknown[]) =>
    JSON.stringify({ app: 'ukp-labor', schemaVersion, formelVersion: '1.0', exportedAt: ts, deviceId: 'd', data: { components } });

  it('Datei mit Schema 1 wird beim Einlesen migriert und ist gültig', () => {
    const r = parseExport(file(1, [v1Laser()]), 2);
    expect(r.fatal).toBeUndefined();
    expect(r.issues).toEqual([]);
    const c = r.file!.data.components[0]!;
    expect(c.typ === 'laserquelle' && c.params.wellenlaengen).toEqual([
      { id: 'w1', lambda: 1030e-9 },
      { id: 'w2', lambda: 515e-9 },
    ]);
    expect(c.updatedAt).toBe(ts);
  });

  it('Schema-2-Datei mit Zahlenliste ist ungültig (keine stille Migration ohne Versionsangabe)', () => {
    const r = parseExport(file(2, [v1Laser()]), 2);
    expect(r.file!.data.components).toHaveLength(0);
    expect(r.issues[0]?.message).toMatch(/wellenlaengen/);
  });

  it('Station mit Strahlengängen, Status und Belegen wird akzeptiert; unbekannter Status nicht', () => {
    const station = {
      ...v1Laser(),
      id: '22222222-2222-4222-8222-222222222222',
      typ: 'station',
      status: 'justage-noetig',
      params: {
        art: 'scanner',
        laserIds: ['11111111-1111-4111-8111-111111111111'],
        strahlengaenge: [{ id: 'a', laserId: '11111111-1111-4111-8111-111111111111', wellenlaengeId: 'w1', status: 'nicht-aufgebaut' }],
        brennweite: 0.1,
        belege: { brennweite: { unbestaetigt: true, quelle: 'Datenblatt S. 2' } },
      },
    };
    expect(parseExport(file(2, [station]), 2).issues).toEqual([]);
    const bad = { ...station, status: 'kaputt' };
    expect(parseExport(file(2, [bad]), 2).issues).toHaveLength(1);
  });
});

describe('Migration Schema 2 → 3', () => {
  const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const at = (d: number) => `2026-11-${String(d).padStart(2, '0')}T10:00:00.000Z`;
  const rec = (n: number, o: object) => ({ id: u(n), createdAt: at(10), updatedAt: at(10), deviceId: 'd', ...o });
  const materials = [rec(1, { name: 'Quarzglas', kurz: 'FS', klasse: 'glas' }), rec(2, { name: 'Silizium', kurz: 'Si', klasse: 'halbleiter' })];
  const v2Samples = () => [
    rec(12, { materialId: u(1), bezeichnung: 'zweite', createdAt: at(12) }),
    rec(11, { materialId: u(1), bezeichnung: 'erste', createdAt: at(11), deleted: true }),
    rec(13, { materialId: u(2), bezeichnung: 'Wafer', createdAt: at(5) }),
    rec(14, { materialId: u(99), bezeichnung: 'ohne Werkstoff', createdAt: at(6) }),
  ];

  it('Proben bekommen IDs je Kürzel in createdAt-Reihenfolge (gelöschte zählen mit), Zeitstempel bleiben', () => {
    const samples: Record<string, unknown>[] = v2Samples();
    const changed = assignProbenIds(materials, samples);
    expect(changed).toHaveLength(4);
    const byId = Object.fromEntries(samples.map((s) => [s.id, s.probenId]));
    expect(byId).toEqual({ [u(11)]: 'FS-001', [u(12)]: 'FS-002', [u(13)]: 'Si-001', [u(14)]: 'P-001' });
    expect(samples.every((s) => s.updatedAt === at(10))).toBe(true);
    // idempotent: vorhandene IDs bleiben, neue Proben bekommen die nächste Nummer
    samples.push(rec(15, { materialId: u(1), createdAt: at(1) }));
    expect(assignProbenIds(materials, samples).map((s) => s.probenId)).toEqual(['FS-003']);
  });

  it('Datei mit Schema 2 wird beim Einlesen migriert: Proben-IDs, Versuche behalten ihre ID ohne Art', () => {
    const exp = rec(20, { versuchsId: 'B1-Si-001', seriesId: u(30), datum: '2026-11-10', params: { w0: 1e-5 }, tags: [], status: 'durchgefuehrt' });
    const text = JSON.stringify({
      app: 'ukp-labor', schemaVersion: 2, formelVersion: '1.1', exportedAt: ts, deviceId: 'd',
      data: { materials, samples: v2Samples(), experiments: [exp] },
    });
    const r = parseExport(text, 3);
    expect(r.issues).toEqual([]);
    expect(r.file!.data.samples.map((s) => s.probenId).sort()).toEqual(['FS-001', 'FS-002', 'P-001', 'Si-001']);
    expect(r.file!.data.samples.find((s) => s.id === u(12))?.bezeichnung).toBe('zweite');
    const e = r.file!.data.experiments[0]!;
    expect(e.versuchsId).toBe('B1-Si-001');
    expect(e.versuchsartId).toBeUndefined();
    expect(e.updatedAt).toBe(at(10));
  });

  it('Schema-3-Datei: Probe ohne probenId ist ungültig; neuere Schemas werden abgelehnt', () => {
    const text = (v: number) =>
      JSON.stringify({ app: 'ukp-labor', schemaVersion: v, formelVersion: '1.1', exportedAt: ts, deviceId: 'd', data: { materials, samples: v2Samples() } });
    expect(parseExport(text(3), 3).issues).toHaveLength(4);
    expect(parseExport(text(4), 3).fatal).toMatch(/neueren App-Version/);
  });
});

describe('Migration Schema 3 → 4', () => {
  const PWR = '5e3d0002-0000-4000-8000-000000000002';
  const SPOT = '5e3d0002-0000-4000-8000-000000000001';
  const seedTs = '2026-01-01T00:00:00.000Z';
  const art = (id: string, kuerzel: string, extra: object = {}) => ({
    id, kuerzel, name: kuerzel, seed: true, createdAt: seedTs, updatedAt: seedTs, deviceId: 'seed', ...extra,
  });

  it('Seed-Art PWR: kein w₀, Leistungsmessung; andere Arten und bewusste Einstellungen bleiben', () => {
    const pwr: Record<string, unknown> = art(PWR, 'PWR');
    expect(migrateVersuchsartV3toV4(pwr)).toBe(true);
    expect(pwr).toMatchObject({ brauchtW0: false, leistungsmessung: true, updatedAt: seedTs });
    expect(migrateVersuchsartV3toV4(pwr)).toBe(false);
    const spot: Record<string, unknown> = art(SPOT, 'SPOT');
    expect(migrateVersuchsartV3toV4(spot)).toBe(false);
    expect(spot.brauchtW0).toBeUndefined();
    const bewusst: Record<string, unknown> = art(PWR, 'PWR', { brauchtW0: true, leistungsmessung: false });
    expect(migrateVersuchsartV3toV4(bewusst)).toBe(false);
    expect(bewusst).toMatchObject({ brauchtW0: true, leistungsmessung: false });
  });

  it('Datei mit Schema 3 wird beim Einlesen migriert, Versuche bleiben unverändert gültig', () => {
    const exp = {
      id: '22222222-2222-4222-8222-222222222222', createdAt: ts, updatedAt: ts, deviceId: 'd',
      versuchsId: 'K-PWR-001', versuchsartId: PWR, seriesId: 'r', datum: '2026-11-26',
      params: { fRep: 300e3, w0Quelle: 'gemessen' }, tags: [], status: 'durchgefuehrt',
    };
    const text = JSON.stringify({
      app: 'ukp-labor', schemaVersion: 3, formelVersion: '1.1', exportedAt: ts, deviceId: 'd',
      data: { versuchsarten: [art(PWR, 'PWR'), art(SPOT, 'SPOT')], experiments: [exp] },
    });
    const r = parseExport(text, 4);
    expect(r.issues).toEqual([]);
    expect(r.file!.data.versuchsarten.find((a) => a.id === PWR)).toMatchObject({ brauchtW0: false, leistungsmessung: true });
    expect(r.file!.data.versuchsarten.find((a) => a.id === SPOT)?.brauchtW0).toBeUndefined();
    expect(r.file!.data.experiments[0]).toEqual(exp);
  });

  it('Schema 4: neue Felder und w₀-Quellen „uebernommen“/„keine“ sind gültig; Raster wird Teilfeld; Schema 6 wird abgelehnt', () => {
    const exp = {
      id: '33333333-3333-4333-8333-333333333333', createdAt: ts, updatedAt: ts, deviceId: 'd',
      versuchsId: 'B1-THR-002', seriesId: 'r', datum: '2026-11-26', tags: [], status: 'durchgefuehrt',
      params: {
        fRep: 300e3, ppTeiler: 30, w0Quelle: 'uebernommen', w0Beleg: 'vom Kollegen übernommen',
        raster: { x: { parameter: 'ePuls', start: 4e-6, schritt: 4e-6, anzahl: 10, abstand: 100e-6 }, y: { parameter: 'wiederholung', anzahl: 5 }, kopien: 1 },
      },
      bezug: ['K-PWR-001'],
      messung: { geraet: 'Ophir 3A', ort: 'nach-scanner', sollgroesse: 'Motorspannung', datei: 'K-PWR-001.csv' },
    };
    const keine = { ...exp, id: '44444444-4444-4444-8444-444444444444', versuchsId: 'K-PWR-002', params: { w0Quelle: 'keine' } };
    const file = (v: number) => JSON.stringify({ app: 'ukp-labor', schemaVersion: v, formelVersion: '1.2', exportedAt: ts, deviceId: 'd', data: { experiments: [exp, keine] } });
    const r = parseExport(file(4), 5);
    expect(r.issues).toEqual([]);
    const { raster, ...rest } = exp.params;
    expect(r.file!.data.experiments).toEqual([{ ...exp, params: { ...rest, teilfelder: [{ id: 't1', ...raster }] } }, keine]);
    expect(parseExport(file(6), 5).fatal).toMatch(/neueren App-Version/);
  });

  it('ungültiger Messort bzw. Rasterparameter wird gemeldet', () => {
    const bad = {
      id: '55555555-5555-4555-8555-555555555555', createdAt: ts, updatedAt: ts, deviceId: 'd',
      versuchsId: 'X-1', seriesId: 'r', datum: '2026-11-26', tags: [], status: 'durchgefuehrt',
      params: { raster: { x: { parameter: 'unbekannt' } } },
    };
    const text = JSON.stringify({ app: 'ukp-labor', schemaVersion: 4, formelVersion: '1.2', exportedAt: ts, deviceId: 'd', data: { experiments: [bad] } });
    expect(parseExport(text, 4).issues).toHaveLength(1);
  });
});

describe('Migration Schema 4 → 5', () => {
  const PWR = '5e3d0002-0000-4000-8000-000000000002';
  const raster = { x: { parameter: 'ePuls', start: 4e-6, schritt: 4e-6, anzahl: 10 }, y: { parameter: 'wiederholung', anzahl: 5 }, kopien: 2 };
  it('Raster wird erstes Teilfeld t1, raster entfällt, updatedAt bleibt', () => {
    const e = { id: 'e', updatedAt: ts, params: { fRep: 300e3, raster } };
    expect(migrateExperimentV4toV5(e)).toBe(true);
    expect(e).toEqual({ id: 'e', updatedAt: ts, params: { fRep: 300e3, teilfelder: [{ id: 't1', ...raster }] } });
    // zweiter Lauf ändert nichts
    expect(migrateExperimentV4toV5(e)).toBe(false);
  });
  it('leeres oder ungültiges Raster entfällt; vorhandene Teilfelder bleiben', () => {
    const leer = { params: { raster: {} } };
    expect(migrateExperimentV4toV5(leer)).toBe(true);
    expect(leer.params).toEqual({});
    const kaputt = { params: { raster: 'x' } };
    migrateExperimentV4toV5(kaputt);
    expect(kaputt.params).toEqual({});
    const beide = { params: { raster, teilfelder: [{ id: 't1', name: 'A' }] } };
    migrateExperimentV4toV5(beide);
    expect(beide.params).toEqual({ teilfelder: [{ id: 't1', name: 'A' }] });
    expect(migrateExperimentV4toV5({ params: { fRep: 1 } })).toBe(false);
  });
  it('Seed-Arten bekommen ihre Vorlage, eigene bzw. geleerte bleibt', () => {
    const pwr: Record<string, unknown> = { id: PWR, updatedAt: ts };
    expect(migrateVersuchsartV4toV5(pwr)).toBe(true);
    expect(pwr.vorlage).toBe(SEED_VORLAGEN[PWR]);
    expect(pwr.updatedAt).toBe(ts);
    const geleert = { id: PWR, vorlage: '' };
    expect(migrateVersuchsartV4toV5(geleert)).toBe(false);
    expect(geleert.vorlage).toBe('');
    expect(migrateVersuchsartV4toV5({ id: 'eigene-art' })).toBe(false);
  });
  it('upgradeRecord nur für ältere Stände', () => {
    const e = { params: { raster } };
    upgradeRecord('experiments', e, 5);
    expect('raster' in e.params).toBe(true);
    upgradeRecord('experiments', e, 4);
    expect('raster' in e.params).toBe(false);
  });
  it('Schema 5: Teilfelder, Schraffur, Tages-Check, Kurve, Vorlage und c_p sind gültig; Ungültiges wird gemeldet', () => {
    const exp = {
      id: '66666666-6666-4666-8666-666666666666', createdAt: ts, updatedAt: ts, deviceId: 'd',
      versuchsId: 'B2-ABL-001', seriesId: 'r', datum: '2026-12-01', tags: [], status: 'durchgefuehrt',
      params: {
        fRep: 300e3,
        teilfelder: [
          { id: 't1', name: 'D1', objekt: 'flaeche', objektGroesse: 0.4e-3, fest: { ueberfahrten: 5 }, x: { parameter: 'ePuls', werte: [4e-6, 8e-6] }, y: { parameter: 'pulsabstandHatch', start: 2e-6 }, x0: 1e-3 },
        ],
        schraffur: { winkel: 0, richtung: 'bi', winkelversatz: 90, fuellung: 'fuellung-kontur', skywriting: 'Modus 2' },
      },
      bezug: ['K-PWR-001'],
      kalibrierung: { einheit: 'V', punkte: [{ soll: 1, p: 0.1 }] },
      tagesCheck: { fokusZ0: 0.0123, marken: 'L', kontrolle: [{ ePuls: 2e-6, soll: 1.5, pGemessen: 0.3 }, {}] },
    };
    const art = { id: '77777777-7777-4777-8777-777777777777', createdAt: ts, updatedAt: ts, deviceId: 'd', kuerzel: 'ABL', name: 'Abtrag', vorlage: 'Ziel: <Ziel>' };
    const mat = { id: '88888888-8888-4888-8888-888888888888', createdAt: ts, updatedAt: ts, deviceId: 'd', name: 'Glas', kurz: 'G', klasse: 'glas', waermekapazitaet: 750, belege: { waermekapazitaet: { quelle: 'Datenblatt' } } };
    const file = (data: object) => JSON.stringify({ app: 'ukp-labor', schemaVersion: 5, formelVersion: '1.3', exportedAt: ts, deviceId: 'd', data });
    const r = parseExport(file({ experiments: [exp], versuchsarten: [art], materials: [mat] }), 5);
    expect(r.issues).toEqual([]);
    expect(r.file!.data.experiments[0]).toEqual(exp);
    expect(r.file!.data.versuchsarten[0]).toEqual(art);
    expect(r.file!.data.materials[0]).toEqual(mat);
    const bad = (params: object) => parseExport(file({ experiments: [{ ...exp, params }] }), 5).issues;
    expect(bad({ teilfelder: [{ name: 'ohne ID' }] })).toHaveLength(1);
    expect(bad({ teilfelder: [{ id: 't1', objekt: 'kreis' }] })).toHaveLength(1);
    expect(bad({ teilfelder: [{ id: 't1', fest: { lambda: 1 } }] })).toHaveLength(1);
    expect(bad({ schraffur: { richtung: 'schraeg' } })).toHaveLength(1);
    expect(parseExport(file({ experiments: [{ ...exp, kalibrierung: { punkte: [{ soll: 1 }] } }] }), 5).issues).toHaveLength(1);
  });
});
