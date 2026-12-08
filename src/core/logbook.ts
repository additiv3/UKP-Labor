/**
 * Logbuch-Logik als reine Funktionen: abgeleitete Werte, Duplizieren, Filter, Tags, Datum.
 */
import { derive, snapshot, type Derived, type DeriveInput } from './physics/derive';
import { nextVersuchsId, versuchsIdPrefix } from './ids';
import type { Experiment, ExperimentParams, ExperimentStatus } from '../data/types';

/**
 * Versuchsparameter → Rechenkern-Eingabe (Fokuslage = z, Pulsabstand direkt oder aus v/f_eff).
 * w₀ mit Quelle „keine“ zählt als nicht angegeben.
 */
export function toDeriveInput(p: ExperimentParams): DeriveInput {
  return {
    lambda: p.lambda,
    tau: p.tau,
    pAvg: p.pAvg,
    ePuls: p.ePuls,
    fRep: p.fRep,
    ppTeiler: p.ppTeiler,
    burstN: p.burst?.anzahl,
    fBurst: p.burst?.freq,
    transmission: p.transmission,
    w0: p.w0Quelle === 'keine' ? undefined : p.w0,
    m2: p.m2,
    z: p.fokuslage,
    v: p.v,
    pulsabstand: p.pulsabstand,
    hatch: p.hatch,
    nPulse: p.nPulse,
  };
}

/** Abgeleitete Werte eines Versuchs; `kappa` (Temperaturleitfähigkeit des Werkstoffs) nur für die Wärmewerte. */
export function deriveExperiment(p: ExperimentParams, kappa?: number): Derived {
  return derive({ ...toDeriveInput(p), kappa });
}

/**
 * Snapshot der abgeleiteten Werte zum Speichern (mit Formelversion).
 * Nur Werte, die sich aus den Versuchsparametern ergeben (keine Materialwerte). f_eff und P_grund nur mit Pulspicker,
 * damit Versuche ohne Pulspicker dieselben Werte wie unter Formelversion 1.1 haben.
 */
export function experimentSnapshot(p: ExperimentParams): NonNullable<Experiment['abgeleitet']> {
  const d = deriveExperiment(p);
  const keep: (keyof Derived)[] = ['ePulsQuelle', 'pAvgQuelle', 'ePuls', 'pAvg', 'pPk', 'w0', 'zR', 'wz', 'F0', 'Fmean', 'F0z', 'I0', 'dx', 'OL', 'N1D', 'N2D', 'OLh', 'nBurst', 'ePulsSub', 'dtSub', 'tBurst', 'F0Sub', 'F0zSub'];
  if (d.ppTeiler !== undefined) keep.push('fEff', 'pAvgGrund');
  const s = snapshot(d);
  const werte: Record<string, number> = {};
  for (const k of keep) if (s.werte[k] !== undefined) werte[k] = s.werte[k];
  return { formelVersion: s.formelVersion, werte };
}

// ---------------------------------------------------------------- Versuchs-ID bei Wechsel von Reihe/Art

/**
 * Neue Versuchs-ID nach einem Wechsel von Reihe oder Art, solange die ID noch nicht fixiert ist.
 *
 * Neu vergeben wird nur, wenn die bisherige ID zum bisherigen Präfix `<Reihe>-<Art>-` passt (also von der App für diese
 * Kombination erzeugt wurde) und das neue Präfix ein anderes ist. Alte IDs (vor 0.11, z. B. `B1-Si-001`) und IDs, die
 * schon vorher nicht zu Reihe/Art passten, bleiben. `existingIds` = alle Versuchs-IDs inkl. gelöschter.
 * Ergebnis: neue ID oder `undefined` (= ID bleibt).
 */
export function autoVersuchsId(
  cur: { versuchsId: string; idFixiert?: boolean },
  vorher: { seriesCode: string; artKuerzel?: string },
  nachher: { seriesCode: string; artKuerzel?: string },
  existingIds: Iterable<string>,
): string | undefined {
  if (cur.idFixiert || !vorher.artKuerzel || !nachher.artKuerzel || !vorher.seriesCode || !nachher.seriesCode) return undefined;
  const alt = versuchsIdPrefix(vorher.seriesCode, vorher.artKuerzel);
  const neu = versuchsIdPrefix(nachher.seriesCode, nachher.artKuerzel);
  if (alt === neu || !cur.versuchsId.startsWith(alt) || cur.versuchsId.startsWith(neu)) return undefined;
  return nextVersuchsId([...existingIds, cur.versuchsId], nachher.seriesCode, nachher.artKuerzel);
}

// ---------------------------------------------------------------- Probenfeld

/** Format eines Felds auf der Probe: „F“ + zwei Ziffern (F01 … F99). */
export const PROBENFELD_MUSTER = /^F\d{2}$/;

/**
 * Eingabe eines Probenfelds vereinheitlichen: Großbuchstaben, ohne Leerzeichen, Buchstabe O hinter dem „F“ als Ziffer 0
 * (FO2 → F02). Mit `pad` wird eine einstellige Nummer aufgefüllt (F3 → F03), gedacht beim Verlassen des Felds.
 */
export function normalizeProbenFeld(input: string | undefined, pad = false): string | undefined {
  const t = input?.toUpperCase().replace(/\s+/g, '');
  if (!t) return undefined;
  if (!t.startsWith('F')) return t;
  const rest = t.slice(1).replace(/O/g, '0');
  return pad && /^\d$/.test(rest) ? `F0${rest}` : `F${rest}`;
}

/** Hinweis, wenn das Feld nicht dem Muster F01 … F99 folgt (sonst `undefined`). */
export function probenFeldHinweis(feld: string | undefined): string | undefined {
  if (!feld) return undefined;
  return PROBENFELD_MUSTER.test(feld) ? undefined : 'Erwartet „F“ und zwei Ziffern, z. B. F03';
}

/** Nächstes freies Feld (höchste F-Nummer + 1) aus den schon belegten Feldern einer Probe. */
export function nextProbenFeld(belegt: Iterable<string | undefined>): string {
  let max = 0;
  for (const f of belegt) {
    const m = f ? /^F(\d+)$/.exec(f) : null;
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `F${String(max + 1).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- w₀-Vorbelegung

/** Werte eines Strahlengangs bzw. seiner Laserquelle für die Vorbelegung. */
export interface Vorbelegung {
  lambda?: number;
  tau?: number;
  m2?: number;
  w0?: number;
}

/** true, wenn w₀ für diesen Versuch vorbelegt werden darf (Art braucht w₀, Schalter „w₀ nicht angeben“ aus). */
export function w0Vorbelegbar(p: ExperimentParams, brauchtW0: boolean): boolean {
  return brauchtW0 && p.w0Quelle !== 'keine';
}

/**
 * Leere Felder aus einem Strahlengang vorbelegen (vorhandene Werte bleiben). w₀ nur, wenn die Versuchsart w₀ braucht
 * und der Schalter „w₀ nicht angeben“ aus ist; ein vorbelegtes w₀ trägt keine Quelle.
 */
export function vorbelegen(p: ExperimentParams, v: Vorbelegung, brauchtW0: boolean): ExperimentParams {
  return {
    ...p,
    lambda: p.lambda ?? v.lambda,
    tau: p.tau ?? v.tau,
    m2: p.m2 ?? v.m2,
    w0: p.w0 ?? (w0Vorbelegbar(p, brauchtW0) ? v.w0 : undefined),
  };
}

/**
 * Schalter „w₀ nicht angeben“: an → w₀, Quelle und Beleg entfernen, Quelle „keine“. Aus → Quelle entfernen und w₀ aus
 * der Vorbelegung (Strahlengang) übernehmen, wenn vorhanden und die Art w₀ braucht.
 */
export function setW0Keine(p: ExperimentParams, an: boolean, vorbelegungW0?: number, brauchtW0 = true): ExperimentParams {
  const rest = { ...p };
  delete rest.w0;
  delete rest.w0Quelle;
  delete rest.w0Beleg;
  if (an) return { ...rest, w0Quelle: 'keine' };
  return brauchtW0 && vorbelegungW0 !== undefined ? { ...rest, w0: vorbelegungW0 } : rest;
}

/** Heutiges Datum als ISO-Datum (lokale Zeit), z. B. „2026-11-13“. */
export function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** ISO-Datum → „TT.MM.JJJJ“. */
export function formatDateDe(iso: string | undefined): string {
  if (!iso) return '–';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}

/** Tags aus Freitext: Trennung durch Komma, Semikolon oder Leerzeichen; ohne „#“, ohne Duplikate. */
export function parseTags(input: string): string[] {
  const out: string[] = [];
  for (const raw of input.split(/[,;\s]+/)) {
    const t = raw.replace(/^#/, '').trim();
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/** Versuchsart für eine neue Versuchs-ID (UUID + Kürzel). */
export interface ArtRef {
  id: string;
  kuerzel: string;
}

export interface DuplicateContext {
  /** alle vorhandenen Versuchs-IDs inkl. gelöschter (für die laufende Nummer) */
  existingIds: Iterable<string>;
  seriesCode: string;
  /** Art der Vorlage bzw. abgefragte Art, falls die Vorlage (alt) keine hat */
  art: ArtRef;
  datum?: string;
  status?: ExperimentStatus;
}

type NewExperiment = Omit<Experiment, 'id' | 'createdAt' | 'updatedAt' | 'deviceId' | 'deleted' | 'idFixiert'>;

/**
 * Kopie als Vorlage: gleiche Art, Parameter (inkl. Teilfelder und Schraffur), Anlage, Probe, Bezug, Messaufbau und Tags;
 * neue ID, heutiges Datum, ohne Bemerkung, ohne Probenfeld (jeder Versuch liegt auf einem eigenen Feld), ohne Tages-Check und
 * ohne Leistungskurve (beides gehört zum jeweiligen Versuchstag).
 */
export function duplicateExperiment(src: Experiment, ctx: DuplicateContext): NewExperiment {
  const params = structuredClone(src.params);
  return {
    versuchsId: nextVersuchsId(ctx.existingIds, ctx.seriesCode, ctx.art.kuerzel),
    versuchsartId: ctx.art.id,
    seriesId: src.seriesId,
    datum: ctx.datum ?? todayIso(),
    systemId: src.systemId,
    laserId: src.laserId,
    optikId: src.optikId,
    scannerId: src.scannerId,
    stationId: src.stationId,
    strahlengangId: src.strahlengangId,
    sampleId: src.sampleId,
    materialId: src.materialId,
    params,
    ...(src.bezug?.length ? { bezug: [...src.bezug] } : {}),
    ...(src.messung ? { messung: structuredClone(src.messung) } : {}),
    abgeleitet: experimentSnapshot(params),
    tags: [...src.tags],
    status: ctx.status ?? 'durchgefuehrt',
  };
}

export interface ExperimentFilter {
  seriesId?: string;
  materialId?: string;
  systemId?: string;
  tag?: string;
  /** ISO-Datum, inklusive */
  von?: string;
  /** ISO-Datum, inklusive */
  bis?: string;
  status?: ExperimentStatus;
  versuchsartId?: string;
  /** nur Versuche mit offenen Platzhaltern (`<…>`) in der Bemerkung */
  offen?: boolean;
  /**
   * Volltext über ID, Bemerkung, Tags, Strategie, Atmosphäre, Absaugung, Probenfeld, Bezug, Beleg w₀, Messaufbau, Schraffur,
   * Teilfeld-Namen und -Notizen, Marken und Fokus-Notiz
   */
  text?: string;
}

// ---------------------------------------------------------------- Platzhalter

const PLATZHALTER = /<([^<>\s][^<>\n]{0,38}[^<>\s]|[^<>\s])>/g;

/**
 * Offene Platzhalter in spitzen Klammern (aus der Vorlage der Versuchsart), z. B. `<Motorspannung>`; ohne Doppelte.
 * Erkannt werden 1–40 Zeichen ohne Zeilenumbruch, die nicht mit einem Leerzeichen beginnen oder enden (`E < 5 µJ > 3`
 * zählt also nicht).
 */
export function offenePlatzhalter(text: string | undefined): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const m of text.matchAll(PLATZHALTER)) if (!out.includes(m[0])) out.push(m[0]);
  return out;
}

/** Bemerkung beim Einfügen einer Vorlage: Vorlage anhängen (mit Leerzeile), leere Bemerkung → nur die Vorlage. */
export function vorlageEinfuegen(bemerkung: string | undefined, vorlage: string): string {
  const b = bemerkung?.trimEnd();
  return b ? `${b}\n\n${vorlage}` : vorlage;
}

export function matchesFilter(e: Experiment, f: ExperimentFilter): boolean {
  if (e.deleted) return false;
  if (f.seriesId && e.seriesId !== f.seriesId) return false;
  if (f.materialId && e.materialId !== f.materialId) return false;
  if (f.systemId && e.systemId !== f.systemId) return false;
  if (f.status && e.status !== f.status) return false;
  if (f.versuchsartId && e.versuchsartId !== f.versuchsartId) return false;
  if (f.tag && !e.tags.includes(f.tag)) return false;
  if (f.offen && offenePlatzhalter(e.bemerkung).length === 0) return false;
  const d = e.datum.slice(0, 10);
  if (f.von && d < f.von) return false;
  if (f.bis && d > f.bis) return false;
  const q = f.text?.trim().toLowerCase();
  if (q) {
    const hay = [
      e.versuchsId,
      e.bemerkung,
      e.params.strategie,
      e.params.atmosphaere,
      e.params.absaugung,
      e.probenFeld,
      e.params.w0Beleg,
      e.messung?.geraet,
      e.messung?.sollgroesse,
      e.messung?.datei,
      e.params.schraffur?.skywriting,
      e.params.schraffur?.sonstiges,
      e.tagesCheck?.marken,
      e.tagesCheck?.fokusNotiz,
      e.kalibrierung?.gueltig,
      ...(e.params.teilfelder ?? []).flatMap((t) => [t.name, t.notiz]),
      ...(e.bezug ?? []),
      ...e.tags,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}

/** Sortierung: neuestes Datum zuerst, dann Versuchs-ID absteigend. */
export function compareExperiments(a: Experiment, b: Experiment): number {
  return b.datum.localeCompare(a.datum) || b.versuchsId.localeCompare(a.versuchsId, 'de', { numeric: true });
}

/** Sortierung innerhalb einer Reihe: Versuchs-ID aufsteigend (B1-ABL-001, -002 …). */
export function compareByVersuchsId(a: Experiment, b: Experiment): number {
  return a.versuchsId.localeCompare(b.versuchsId, 'de', { numeric: true });
}
