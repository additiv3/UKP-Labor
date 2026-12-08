/**
 * zod-Schemas für das Exportformat (docs/05_export-sync.md). Validierung beim Import.
 * Unbekannte Zusatzfelder bleiben erhalten (looseObject), damit nichts verloren geht.
 */
import { z } from 'zod';
import {
  BANDS,
  BETRIEBS_STATUS,
  COMPONENT_TYPES,
  MATERIAL_CLASSES,
  MESSORTE,
  RASTER_PARAMETER,
  SCHRAFFUR_FUELLUNGEN,
  SCHRAFFUR_RICHTUNGEN,
  STATION_ARTEN,
  SYNC_TABLES,
  TEILFELD_FEST,
  TEILFELD_OBJEKTE,
  W0_QUELLEN,
  type SyncTable,
} from '../../data/types';
import { upgradeData } from './migrate';
import { APP_ID, emptyData, type ParseResult, type ValidationIssue } from './format';

// zod-freie Teile des Formats (für bestehende Importe weiter von hier erreichbar)
export { APP_ID, emptyData };
export type { ExportData, ExportFile, ParseResult, ValidationIssue } from './format';

const uuidish = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isoDateTime = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'kein gültiger Zeitstempel');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'kein gültiges Datum');
const num = z.number().refine(Number.isFinite, 'keine endliche Zahl');
const optNum = num.optional();
const optStr = z.string().optional();

const base = {
  id: z.string().regex(uuidish, 'keine UUID'),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  deleted: z.boolean().optional(),
  deviceId: z.string(),
};

export const systemSchema = z.looseObject({ ...base, name: z.string(), standort: optStr, beschreibung: optStr, notizen: optStr });

const belege = z.record(z.string(), z.looseObject({ unbestaetigt: z.boolean().optional(), quelle: optStr })).optional();
const status = z.enum(BETRIEBS_STATUS).optional();

const componentBase = {
  ...base,
  systemId: z.string(),
  name: z.string(),
  hersteller: optStr,
  modell: optStr,
  datenblatt: optStr,
  notizen: optStr,
  status,
};

const wellenlaengeSchema = z.looseObject({
  id: z.string().min(1),
  lambda: optNum,
  bezeichnung: optStr,
  pMax: optNum,
  ePulsMax: optNum,
  m2: optNum,
  notiz: optStr,
  belege,
});

const strahlengangSchema = z.looseObject({
  id: z.string().min(1),
  laserId: optStr,
  wellenlaengeId: optStr,
  band: z.enum(BANDS).optional(),
  status,
  w0: optNum,
  notiz: optStr,
  belege,
});

export const componentSchema = z.discriminatedUnion('typ', [
  z.looseObject({
    ...componentBase,
    typ: z.literal('laserquelle'),
    params: z.looseObject({
      wellenlaengen: z.array(wellenlaengeSchema),
      pMax: optNum,
      ePulsMax: optNum,
      fRepMin: optNum,
      fRepMax: optNum,
      tauMin: optNum,
      tauMax: optNum,
      m2: optNum,
      rohstrahlRadius: optNum,
      burst: z.boolean().optional(),
      burstInfo: optStr,
      belege,
    }),
  }),
  z.looseObject({
    ...componentBase,
    typ: z.literal('station'),
    params: z.looseObject({
      art: z.enum(STATION_ARTEN).optional(),
      laserIds: z.array(z.string()),
      strahlengaenge: z.array(strahlengangSchema),
      brennweite: optNum,
      objektiv: optStr,
      feldgroesse: optNum,
      belege,
    }),
  }),
  z.looseObject({
    ...componentBase,
    typ: z.literal('optik'),
    params: z.looseObject({
      brennweite: optNum,
      typ: z.enum(['f-theta', 'linse', 'objektiv']).optional(),
      eingangsapertur: optNum,
      w0Datenblatt: optNum,
      feldgroesse: optNum,
      belege,
    }),
  }),
  z.looseObject({
    ...componentBase,
    typ: z.literal('scanner'),
    params: z.looseObject({ vMax: optNum, feldgroesse: optNum, apertur: optNum, belege }),
  }),
  z.looseObject({
    ...componentBase,
    typ: z.literal('achsen'),
    params: z.looseObject({ anzahl: optNum, verfahrwege: optStr, genauigkeit: optNum, belege }),
  }),
  z.looseObject({
    ...componentBase,
    typ: z.enum(COMPONENT_TYPES.filter((t) => !['laserquelle', 'station', 'optik', 'scanner', 'achsen'].includes(t)) as [
      'strahlformung',
      'leistungsmesser',
      'messgeraet',
      'sonstiges',
    ]),
    params: z.looseObject({ freitext: optStr }),
  }),
]);

export const materialSchema = z.looseObject({
  ...base,
  name: z.string(),
  kurz: z.string(),
  klasse: z.enum(MATERIAL_CLASSES),
  bandluecke: optNum,
  brechungsindex: optNum,
  dichte: optNum,
  waermeleitfaehigkeit: optNum,
  schmelzTemp: optNum,
  waermekapazitaet: optNum,
  notizen: optStr,
  belege,
  seed: z.boolean().optional(),
});

export const litValueSchema = z.looseObject({
  ...base,
  materialId: z.string(),
  groesse: z.enum(['Fth', 'delta', 'S', 'sonstig']),
  wert: num,
  einheit: z.string(),
  lambda: optNum,
  tau: optNum,
  nPulse: optNum,
  methode: optStr,
  citekey: z.string().min(1, 'Citekey fehlt'),
  notiz: optStr,
});

export const sampleSchema = z.looseObject({
  ...base,
  probenId: z.string().min(1, 'Proben-ID fehlt'),
  materialId: z.string(),
  bezeichnung: optStr,
  lieferant: optStr,
  charge: optStr,
  dicke: optNum,
  oberflaeche: optStr,
  orientierung: optStr,
  lagerort: optStr,
  notiz: optStr,
});

export const versuchsartSchema = z.looseObject({
  ...base,
  kuerzel: z.string().min(1, 'Kürzel fehlt'),
  name: z.string(),
  beschreibung: optStr,
  brauchtW0: z.boolean().optional(),
  leistungsmessung: z.boolean().optional(),
  vorlage: optStr,
  seed: z.boolean().optional(),
});

const rasterAchseSchema = z.looseObject({
  parameter: z.enum(RASTER_PARAMETER).optional(),
  name: optStr,
  start: optNum,
  schritt: optNum,
  anzahl: optNum,
  werte: z.array(num).optional(),
  abstand: optNum,
});

const teilfeldSchema = z.looseObject({
  id: z.string().min(1, 'Teilfeld-ID fehlt'),
  name: optStr,
  objekt: z.enum(TEILFELD_OBJEKTE).optional(),
  objektGroesse: optNum,
  fest: z.partialRecord(z.enum(TEILFELD_FEST), num).optional(),
  x: rasterAchseSchema.optional(),
  y: rasterAchseSchema.optional(),
  kopien: optNum,
  x0: optNum,
  y0: optNum,
  kopienAbstand: optNum,
  notiz: optStr,
});

const schraffurSchema = z.looseObject({
  winkel: optNum,
  richtung: z.enum(SCHRAFFUR_RICHTUNGEN).optional(),
  winkelversatz: optNum,
  fuellung: z.enum(SCHRAFFUR_FUELLUNGEN).optional(),
  skywriting: optStr,
  sonstiges: optStr,
});

export const seriesSchema = z.looseObject({
  ...base,
  code: z.string(),
  titel: z.string(),
  ziel: optStr,
  status: z.enum(['geplant', 'laufend', 'abgeschlossen']),
  notizen: optStr,
  standardVersuchsartId: optStr,
});

export const experimentSchema = z.looseObject({
  ...base,
  versuchsId: z.string().min(1),
  versuchsartId: optStr,
  idFixiert: z.boolean().optional(),
  seriesId: z.string(),
  datum: isoDate,
  systemId: optStr,
  laserId: optStr,
  optikId: optStr,
  scannerId: optStr,
  stationId: optStr,
  strahlengangId: optStr,
  sampleId: optStr,
  probenFeld: optStr,
  materialId: optStr,
  params: z.looseObject({
    lambda: optNum,
    tau: optNum,
    pAvg: optNum,
    ePuls: optNum,
    fRep: optNum,
    ppTeiler: optNum,
    burst: z.looseObject({ anzahl: optNum, freq: optNum, info: optStr }).optional(),
    transmission: optNum,
    w0: optNum,
    w0Quelle: z.enum(W0_QUELLEN).optional(),
    w0Beleg: optStr,
    m2: optNum,
    fokuslage: optNum,
    v: optNum,
    pulsabstand: optNum,
    hatch: optNum,
    nPulse: optNum,
    ueberfahrten: optNum,
    teilfelder: z.array(teilfeldSchema).optional(),
    schraffur: schraffurSchema.optional(),
    strategie: optStr,
    atmosphaere: optStr,
    absaugung: optStr,
  }),
  bezug: z.array(z.string()).optional(),
  messung: z
    .looseObject({
      geraetId: optStr,
      geraet: optStr,
      ort: z.enum(MESSORTE).optional(),
      sollgroesse: optStr,
      sollwerte: optStr,
      datei: optStr,
    })
    .optional(),
  kalibrierung: z
    .looseObject({
      einheit: optStr,
      punkte: z.array(z.looseObject({ soll: num, p: num })),
      gueltig: optStr,
    })
    .optional(),
  tagesCheck: z
    .looseObject({
      fokusZ0: optNum,
      fokusNotiz: optStr,
      marken: optStr,
      kontrolle: z.array(z.looseObject({ ePuls: optNum, soll: optNum, pGemessen: optNum })).optional(),
    })
    .optional(),
  abgeleitet: z.looseObject({ formelVersion: z.string(), werte: z.record(z.string(), num) }).optional(),
  bemerkung: optStr,
  tags: z.array(z.string()),
  status: z.enum(['geplant', 'durchgefuehrt', 'verworfen']),
});

export const noteSchema = z.looseObject({
  ...base,
  titel: z.string(),
  inhalt: z.string(),
  datum: isoDate,
  typ: z.enum(['tagebuch', 'notiz']),
  tags: z.array(z.string()),
  links: z.array(z.string()),
});

export const ENTITY_SCHEMAS: Record<SyncTable, z.ZodType> = {
  systems: systemSchema,
  components: componentSchema,
  materials: materialSchema,
  litValues: litValueSchema,
  samples: sampleSchema,
  versuchsarten: versuchsartSchema,
  series: seriesSchema,
  experiments: experimentSchema,
  notes: noteSchema,
};

export const exportHeaderSchema = z.looseObject({
  app: z.literal(APP_ID, { error: 'Keine UKP-Labor-Datei' }),
  schemaVersion: z.number().int().positive(),
  formelVersion: z.string(),
  exportedAt: isoDateTime,
  deviceId: z.string(),
  deviceName: z.string().optional(),
  data: z.looseObject(Object.fromEntries(SYNC_TABLES.map((t) => [t, z.array(z.unknown()).optional()]))),
});


/** JSON-Text prüfen. Ungültige Einzeldatensätze werden übersprungen, die Datei bleibt nutzbar. */
export function parseExport(text: string, currentSchemaVersion: number): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { issues: [], fatal: 'Die Datei ist kein gültiges JSON.' };
  }
  const head = exportHeaderSchema.safeParse(raw);
  if (!head.success) {
    const msg = head.error.issues[0]?.message ?? 'unbekannter Fehler';
    return { issues: [], fatal: `Keine gültige UKP-Labor-Exportdatei (${msg}).` };
  }
  if (head.data.schemaVersion > currentSchemaVersion) {
    return {
      issues: [],
      fatal: `Die Datei stammt aus einer neueren App-Version (Schema ${head.data.schemaVersion}, diese App: ${currentSchemaVersion}). Bitte die App aktualisieren.`,
    };
  }
  const issues: ValidationIssue[] = [];
  const data = emptyData();
  // Ältere Dateien erst auf das aktuelle Schema heben (gleiche Migration wie in der Datenbank)
  const tables = Object.fromEntries(
    SYNC_TABLES.map((t) => [t, structuredClone((head.data.data[t] as unknown[] | undefined) ?? [])]),
  ) as Record<SyncTable, unknown[]>;
  upgradeData(tables, head.data.schemaVersion);
  for (const t of SYNC_TABLES) {
    const arr = (head.data.data[t] as unknown[] | undefined) ?? [];
    tables[t].forEach((up, index) => {
      const rec = arr[index];
      const r = ENTITY_SCHEMAS[t].safeParse(up);
      if (r.success) (data[t] as unknown[]).push(r.data);
      else {
        const id = typeof rec === 'object' && rec && 'id' in rec ? String((rec as { id: unknown }).id) : undefined;
        const first = r.error.issues[0];
        issues.push({ table: t, index, id, message: `${first?.path.join('.') || '(Datensatz)'}: ${first?.message ?? 'ungültig'}` });
      }
    });
  }
  const h = head.data;
  return {
    file: {
      app: APP_ID,
      schemaVersion: h.schemaVersion,
      formelVersion: h.formelVersion,
      exportedAt: h.exportedAt,
      deviceId: h.deviceId,
      deviceName: h.deviceName,
      data,
    },
    issues,
  };
}
