/**
 * Teilfelder und Parameterplan (ab 0.13): Ein Versuch beschreibt beliebig viele Teilfelder auf der Probe (z. B. „A“, „B1“,
 * „D1“), jedes mit Objekt (Punkt, Linie, Quadrat), festen Werten und einem Raster (Achsen x/y, Kopien). Daraus entsteht der
 * Parameterplan: eine Zeile pro Objekt mit den eingestellten und abgeleiteten Werten (F₀, P_avg, v, OL, N₂D, Zeit, Sollwert).
 * Reine Funktionen, Werte in SI.
 */
import {
  TEILFELD_FEST,
  type ExperimentParams,
  type RasterAchse,
  type RasterParameter,
  type Schraffur,
  type SchraffurFuellung,
  type SchraffurRichtung,
  type Teilfeld,
  type TeilfeldFestKey,
  type TeilfeldObjekt,
} from '../data/types';
import { derive, type Derived } from './physics/derive';
import { effectiveRepRate } from './physics/pulsepicker';
import { processingTime } from './physics/scan';
import { formatNumber, formatSI } from './physics/units';
import { toDeriveInput } from './logbook';
import { RASTER_META, achseBelegt, achsenAnzahl, cleanRaster, formatRasterWert, rasterText, rasterWerte } from './raster';
import { csvNumber, csvText } from './exchange/csv';

export const OBJEKT_LABEL: Record<TeilfeldObjekt, string> = {
  punkt: 'Punkt (Krater)',
  linie: 'Linie',
  flaeche: 'Quadrat (Fläche)',
};

/** Obergrenze für den Plan (ein Tippfehler soll keine Million Zeilen erzeugen). */
export const PLAN_MAX = 5000;

/** Anzeigename: Kurzname oder „T1“, „T2“ … */
export function teilfeldName(tf: Pick<Teilfeld, 'name'>, index: number): string {
  return tf.name?.trim() || `T${index + 1}`;
}

/** Nächste freie Teilfeld-ID (`t1`, `t2` …), stabil innerhalb des Versuchs. */
export function neueTeilfeldId(list: readonly Pick<Teilfeld, 'id'>[]): string {
  let max = 0;
  for (const t of list) {
    const m = /^t(\d+)$/.exec(t.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `t${max + 1}`;
}

/** Vorschlag für den nächsten Kurznamen: nach „D1“ kommt „D2“, nach „A“ kommt „B“. */
export function naechsterName(list: readonly Pick<Teilfeld, 'name'>[]): string {
  const last = [...list].reverse().find((t) => t.name?.trim())?.name?.trim();
  if (!last) return 'A';
  const num = /^(.*?)(\d+)$/.exec(last);
  if (num) return `${num[1]}${Number(num[2]) + 1}`;
  if (/^[A-Y]$/.test(last)) return String.fromCharCode(last.charCodeAt(0) + 1);
  return `${last}2`;
}

/** Teilfeld ohne leere Angaben (die ID bleibt immer). */
export function cleanTeilfeld(tf: Teilfeld): Teilfeld {
  const r = cleanRaster({ x: tf.x, y: tf.y, kopien: tf.kopien }) ?? {};
  const fest = tf.fest ? (Object.fromEntries(Object.entries(tf.fest).filter(([, v]) => v !== undefined)) as Teilfeld['fest']) : undefined;
  const out: Teilfeld = { id: tf.id, ...r };
  if (tf.name?.trim()) out.name = tf.name;
  if (tf.objekt) out.objekt = tf.objekt;
  for (const k of ['objektGroesse', 'x0', 'y0', 'kopienAbstand'] as const) if (tf[k] !== undefined) out[k] = tf[k];
  if (fest && Object.keys(fest).length) out.fest = fest;
  if (tf.notiz?.trim()) out.notiz = tf.notiz;
  return out;
}

// ---------------------------------------------------------------- Parameter eines Punkts

/**
 * Parameter eines Rasterpunkts: Grundeinstellung des Versuchs ← feste Werte des Teilfelds ← Achswerte.
 * Kopplungen: E_p ersetzt P_avg (und umgekehrt); ein gesetzter Pulsabstand bestimmt v = Δx · f_eff, eine gesetzte
 * Geschwindigkeit entfernt einen festen Pulsabstand; „Δx = h“ setzt beide.
 */
export function punktParams(
  base: ExperimentParams,
  fest: Teilfeld['fest'],
  achsen: readonly (readonly [RasterParameter | undefined, number | undefined])[],
): ExperimentParams {
  const p: ExperimentParams = { ...base };
  delete p.teilfelder;
  const gesetzt = new Set<string>();
  const apply = (k: RasterParameter | TeilfeldFestKey | undefined, v: number | undefined) => {
    if (k === undefined || v === undefined || k === 'wiederholung' || k === 'sonstig') return;
    if (k === 'pulsabstandHatch') {
      p.pulsabstand = v;
      p.hatch = v;
      gesetzt.add('pulsabstand').add('hatch');
      return;
    }
    if (k === 'ePuls') delete p.pAvg;
    if (k === 'pAvg') delete p.ePuls;
    p[k] = v;
    gesetzt.add(k);
  };
  for (const k of TEILFELD_FEST) apply(k, fest?.[k]);
  for (const [k, v] of achsen) apply(k, v);
  if (gesetzt.has('pulsabstand') && !gesetzt.has('v')) {
    const f = effectiveRepRate(p.fRep, p.ppTeiler);
    p.v = p.pulsabstand !== undefined && f !== undefined ? Number((p.pulsabstand * f).toPrecision(12)) : undefined;
  } else if (gesetzt.has('v') && !gesetzt.has('pulsabstand')) delete p.pulsabstand;
  return p;
}

/**
 * Netto-Bearbeitungszeit eines Objekts (ohne Sprung-, Beschleunigungs- und Wartezeiten):
 * Punkt N_ü · N / f_eff · Linie N_ü · L / v · Quadrat N_ü · a² / (v · h).
 */
export function objektZeit(objekt: TeilfeldObjekt | undefined, groesse: number | undefined, p: ExperimentParams, d: Derived): number | undefined {
  const nue = p.ueberfahrten ?? 1;
  switch (objekt) {
    case 'punkt':
      return d.tPeriode === undefined ? undefined : nue * (p.nPulse ?? 1) * d.tPeriode;
    case 'linie':
      return groesse === undefined || !p.v ? undefined : (nue * groesse) / p.v;
    case 'flaeche':
      return groesse === undefined ? undefined : processingTime(nue, groesse * groesse, p.v, p.hatch);
    default:
      return undefined;
  }
}

// ---------------------------------------------------------------- Plan

export interface PlanZeile {
  /** z. B. „D1-Z1-S01“ bzw. mit Kopien „B1-K2-Z3-S05“ */
  objekt: string;
  feld: string;
  teilfeldId: string;
  kopie: number;
  zeile: number;
  spalte: number;
  /** m — Bezugspunkt (oben links) zum Nullpunkt, wenn aus Ursprung und Abständen berechenbar */
  x?: number;
  y?: number;
  /** Wert der Achse x bzw. y (SI), wenn die Achse Werte hat */
  wx?: number;
  wy?: number;
  params: ExperimentParams;
  d: Derived;
  /** s — Netto-Bearbeitungszeit des Objekts */
  t?: number;
  /** Sollwert laut Leistungskurve (Einheit der Kurve) */
  soll?: number;
}

export interface PlanOptionen {
  /** Sollwert aus der Pulsenergie an der Quelle (Leistungskurve); fehlt → kein Sollwert */
  soll?: (ePulsQuelle: number | undefined) => number | undefined;
  /** Temperaturleitfähigkeit für Wärmewerte (optional) */
  kappa?: number;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Wert der Achse am Index i (undefined bei Wiederholung oder unvollständiger Achse). */
function achsWert(a: RasterAchse | undefined, werte: number[], i: number): number | undefined {
  if (!a || a.parameter === 'wiederholung') return undefined;
  return werte[i];
}

/** Position entlang einer Achse; ab dem zweiten Punkt nur mit Abstand. */
function pos(start: number, index: number, abstand: number | undefined): number | undefined {
  if (index === 0) return start;
  return abstand === undefined ? undefined : Number((start + index * abstand).toPrecision(12));
}

/** Plan eines Teilfelds (Kopie → Zeile → Spalte). */
export function teilfeldPlan(base: ExperimentParams, tf: Teilfeld, index: number, opts: PlanOptionen = {}, max = PLAN_MAX): PlanZeile[] {
  const name = teilfeldName(tf, index);
  const ax = achseBelegt(tf.x) ? tf.x : undefined;
  const ay = achseBelegt(tf.y) ? tf.y : undefined;
  const xs = ax ? rasterWerte(ax) : [];
  const ys = ay ? rasterWerte(ay) : [];
  const nx = achsenAnzahl(ax);
  const ny = achsenAnzahl(ay);
  const nk = tf.kopien !== undefined && tf.kopien >= 1 ? Math.round(tf.kopien) : 1;
  const out: PlanZeile[] = [];
  for (let k = 0; k < nk; k++) {
    const kx = pos(tf.x0 ?? 0, k, tf.kopienAbstand);
    for (let z = 0; z < ny; z++) {
      const wy = achsWert(ay, ys, z);
      for (let s = 0; s < nx; s++) {
        if (out.length >= max) return out;
        const wx = achsWert(ax, xs, s);
        const params = punktParams(base, tf.fest, [
          [ax?.parameter, wx],
          [ay?.parameter, wy],
        ]);
        const d = derive({ ...toDeriveInput(params), kappa: opts.kappa });
        const sx = kx === undefined ? undefined : pos(kx, s, ax?.abstand);
        out.push({
          objekt: [name, nk > 1 ? `K${k + 1}` : undefined, `Z${z + 1}`, `S${pad2(s + 1)}`].filter(Boolean).join('-'),
          feld: name,
          teilfeldId: tf.id,
          kopie: k + 1,
          zeile: z + 1,
          spalte: s + 1,
          x: sx,
          y: pos(tf.y0 ?? 0, z, ay?.abstand === undefined ? undefined : -ay.abstand),
          wx,
          wy,
          params,
          d,
          t: objektZeit(tf.objekt, tf.objektGroesse, params, d),
          soll: opts.soll?.(d.ePulsQuelle),
        });
      }
    }
  }
  return out;
}

/** Plan aller Teilfelder eines Versuchs; `abgeschnitten` bei mehr als `PLAN_MAX` Objekten. */
export function versuchsPlan(params: ExperimentParams, opts: PlanOptionen = {}): { zeilen: PlanZeile[]; abgeschnitten: boolean } {
  const zeilen: PlanZeile[] = [];
  const tfs = params.teilfelder ?? [];
  for (let i = 0; i < tfs.length; i++) {
    const rest = PLAN_MAX - zeilen.length;
    if (rest <= 0) return { zeilen, abgeschnitten: true };
    zeilen.push(...teilfeldPlan(params, tfs[i]!, i, opts, rest));
  }
  const gesamt = teilfelderPunkte(tfs) ?? 0;
  return { zeilen, abgeschnitten: gesamt > zeilen.length };
}

/** Summe der Netto-Zeiten (nur Objekte mit Zeit) und Anzahl Objekte ohne Zeit. */
export function planZeit(zeilen: readonly PlanZeile[]): { t: number; ohneZeit: number } {
  let t = 0;
  let ohneZeit = 0;
  for (const z of zeilen) {
    if (z.t === undefined) ohneZeit++;
    else t += z.t;
  }
  return { t, ohneZeit };
}

// ---------------------------------------------------------------- Texte

/** Feste Werte als Text, z. B. „E_p 20 µJ, Δx 4 µm“. */
export function festText(fest: Teilfeld['fest']): string | undefined {
  if (!fest) return undefined;
  const teile = TEILFELD_FEST.filter((k) => fest[k] !== undefined).map((k) => `${RASTER_META[k].symbol} ${formatRasterWert(k, fest[k])}`);
  return teile.length ? teile.join(', ') : undefined;
}

/** Kurztext eines Teilfelds, z. B. „D1: Quadrat (Fläche) 400 µm · N_ü 5 · x: E_p 4 µJ … 40 µJ (Δ 4 µJ, 10×) · … · 50 Punkte“. */
export function teilfeldText(tf: Teilfeld, index: number): string {
  const objekt = tf.objekt ? `${OBJEKT_LABEL[tf.objekt]}${tf.objektGroesse !== undefined ? ` ${formatSI(tf.objektGroesse, 'm')}` : ''}` : undefined;
  const teile = [objekt, festText(tf.fest), rasterText(tf)].filter(Boolean);
  return `${teilfeldName(tf, index)}: ${teile.length ? teile.join(' · ') : '–'}`;
}

/** Alle Teilfelder als ein Text (CSV-Spalte, Druck), getrennt durch „ | “. */
export function teilfelderText(list: readonly Teilfeld[] | undefined): string | undefined {
  if (!list?.length) return undefined;
  return list.map((tf, i) => teilfeldText(tf, i)).join(' | ');
}

/** Gesamtzahl der Objekte aller Teilfelder; `undefined`, wenn es keine gibt. */
export function teilfelderPunkte(list: readonly Teilfeld[] | undefined): number | undefined {
  if (!list?.length) return undefined;
  return list.reduce((n, tf) => {
    const k = tf.kopien !== undefined && tf.kopien >= 1 ? Math.round(tf.kopien) : 1;
    return n + achsenAnzahl(achseBelegt(tf.x) ? tf.x : undefined) * achsenAnzahl(achseBelegt(tf.y) ? tf.y : undefined) * k;
  }, 0);
}

// ---------------------------------------------------------------- Schraffur

export const RICHTUNG_LABEL: Record<SchraffurRichtung, string> = { uni: 'unidirektional', bi: 'bidirektional (Mäander)' };
export const FUELLUNG_LABEL: Record<SchraffurFuellung, string> = {
  fuellung: 'nur Füllung',
  kontur: 'nur Kontur',
  'fuellung-kontur': 'Füllung + Kontur',
};

/** Schraffur als Text, z. B. „0°, bidirektional (Mäander), Versatz 90° je Überfahrt, Füllung + Kontur, Skywriting Modus 2“. */
export function schraffurText(s: Schraffur | undefined): string | undefined {
  if (!s) return undefined;
  const teile = [
    s.winkel !== undefined ? `${formatNumber(s.winkel)}°` : undefined,
    s.richtung ? RICHTUNG_LABEL[s.richtung] : undefined,
    s.winkelversatz ? `Versatz ${formatNumber(s.winkelversatz)}° je Überfahrt` : undefined,
    s.fuellung ? FUELLUNG_LABEL[s.fuellung] : undefined,
    s.skywriting?.trim() ? `Skywriting ${s.skywriting.trim()}` : undefined,
    s.sonstiges?.trim() || undefined,
  ].filter(Boolean);
  return teile.length ? teile.join(', ') : undefined;
}

/** Schraffur ohne leere Angaben; `undefined`, wenn nichts übrig bleibt. */
export function cleanSchraffur(s: Schraffur | undefined): Schraffur | undefined {
  if (!s) return undefined;
  const o = Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined && v !== '')) as Schraffur;
  return Object.keys(o).length ? o : undefined;
}

// ---------------------------------------------------------------- CSV

export const PLAN_COLUMNS = [
  'versuch', 'objekt', 'feld', 'kopie', 'zeile', 'spalte', 'x_mm', 'y_mm', 'ePuls_uJ', 'pAvg_W', 'transmission', 'fRep_kHz',
  'ppTeiler', 'fEff_kHz', 'F0_J_cm2', 'F0z_J_cm2', 'fokuslage_um', 'v_mm_s', 'pulsabstand_um', 'hatch_um', 'nPulse',
  'ueberfahrten', 'OL', 'N1D', 'N2D', 't_netto_s', 'sollwert', 'soll_einheit',
] as const;

/** Parameterplan als CSV (Spalten `PLAN_COLUMNS`, Labor-Einheiten im Kopf, UTF-8 mit BOM). */
export function buildPlanCsv(versuchsId: string, zeilen: readonly PlanZeile[], sollEinheit?: string): string {
  const rows = zeilen.map((z) => {
    const p = z.params;
    const d = z.d;
    return [
      versuchsId,
      z.objekt,
      z.feld,
      String(z.kopie),
      String(z.zeile),
      String(z.spalte),
      csvNumber(z.x, 1e3),
      csvNumber(z.y, 1e3),
      csvNumber(d.ePulsQuelle, 1e6),
      csvNumber(d.pAvgQuelle),
      csvNumber(p.transmission),
      csvNumber(p.fRep, 1e-3),
      csvNumber(d.ppTeiler),
      csvNumber(d.fEff, 1e-3),
      csvNumber(d.F0, 1e-4),
      csvNumber(d.F0z, 1e-4),
      csvNumber(p.fokuslage, 1e6),
      csvNumber(p.v, 1e3),
      csvNumber(p.pulsabstand ?? d.dx, 1e6),
      csvNumber(p.hatch, 1e6),
      csvNumber(p.nPulse),
      csvNumber(p.ueberfahrten),
      csvNumber(d.OL),
      csvNumber(d.N1D),
      csvNumber(d.N2D),
      csvNumber(z.t),
      csvNumber(z.soll),
      z.soll !== undefined ? (sollEinheit ?? '') : '',
    ];
  });
  return csvText(PLAN_COLUMNS, rows);
}

/** Dateiname nach Namenskonvention: `JJJJMMTT_<Versuchs-ID>_tabelle_parameter.csv`. */
export function planDateiname(versuchsId: string, heute = new Date()): string {
  const d = `${heute.getFullYear()}${pad2(heute.getMonth() + 1)}${pad2(heute.getDate())}`;
  return `${d}_${versuchsId}_tabelle_parameter.csv`;
}
