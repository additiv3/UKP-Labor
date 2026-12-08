/**
 * Leistungskurve eines Versuchs finden: Der Versuch verweist im Feld „Bezug“ auf einen Kalibrierversuch (meist Art PWR) mit
 * Stützpunkten Sollwert → P. Die Frequenz der Kurve f_K ist f_eff des Kalibrierversuchs (f_rep / Teiler).
 * Reine Funktionen; die Formeln stehen in `physics/kalibrierung.ts`.
 */
import type { Experiment, KalibrierPunkt, Kalibrierung, Leistungskontrolle } from '../data/types';
import { kalibrierPunkte, leistungBeiSoll, sollFuerPulsenergie } from './physics/kalibrierung';
import { formatNumber, formatSI } from './physics/units';
import { effectiveRepRate } from './physics/pulsepicker';
import type { Num } from './physics/util';

export interface Leistungskurve {
  /** Versuch, der die Kurve trägt */
  versuch: Experiment;
  punkte: KalibrierPunkt[];
  einheit?: string;
  gueltig?: string;
  /** Hz — Frequenz der Kurve (f_eff des Kalibrierversuchs) */
  fKurve: Num;
}

/** Kurve eines Versuchs, wenn er mindestens zwei gültige Stützpunkte hat. */
export function kurveAusVersuch(e: Experiment): Leistungskurve | undefined {
  const punkte = kalibrierPunkte(e.kalibrierung?.punkte);
  if (e.deleted || punkte.length < 2) return undefined;
  return {
    versuch: e,
    punkte,
    einheit: e.kalibrierung?.einheit,
    gueltig: e.kalibrierung?.gueltig,
    fKurve: effectiveRepRate(e.params.fRep, e.params.ppTeiler),
  };
}

/** Alle Versuche mit Leistungskurve, neueste zuerst (für die Auswahl im Rechner). */
export function alleKurven(alle: readonly Experiment[]): Leistungskurve[] {
  return alle
    .flatMap((e) => {
      const k = kurveAusVersuch(e);
      return k ? [k] : [];
    })
    .sort((a, b) => b.versuch.datum.localeCompare(a.versuch.datum) || b.versuch.versuchsId.localeCompare(a.versuch.versuchsId, 'de', { numeric: true }));
}

/** Erste Kurve unter den Bezügen des Versuchs (Reihenfolge des Felds „Bezug“). */
export function kurveFuerVersuch(e: Pick<Experiment, 'bezug'>, alle: readonly Experiment[]): Leistungskurve | undefined {
  for (const ref of e.bezug ?? []) {
    const ziel = alle.find((x) => !x.deleted && x.versuchsId === ref);
    const k = ziel && kurveAusVersuch(ziel);
    if (k) return k;
  }
  return undefined;
}

/** Sollwert für eine Pulsenergie an der Quelle [J] mit dieser Kurve. */
export function sollwert(k: Leistungskurve | undefined, ePulsQuelle: Num): Num {
  return k ? sollFuerPulsenergie(k.punkte, ePulsQuelle, k.fKurve) : undefined;
}

/** true, wenn der Versuch mit einer anderen effektiven Frequenz läuft als die Kurve (Hinweis in der Anzeige). */
export function frequenzWeichtAb(k: Leistungskurve, fEff: Num): boolean {
  if (k.fKurve === undefined || fEff === undefined) return false;
  return Math.abs(fEff / k.fKurve - 1) > 1e-6;
}

// ---------------------------------------------------------------- Texte (CSV, Druck)

/** Kurztext der Kurve, z. B. „6 Punkte, 0 … 5 V → 0,1 W … 3,4 W (Preset 80 W)“. */
export function kalibrierungText(k: Kalibrierung | undefined): string | undefined {
  const punkte = kalibrierPunkte(k?.punkte);
  if (!punkte.length) return undefined;
  const e = k?.einheit ? ` ${k.einheit}` : '';
  const first = punkte[0]!;
  const last = punkte[punkte.length - 1]!;
  const bereich = punkte.length > 1 ? `, ${formatNumber(first.soll)} … ${formatNumber(last.soll)}${e} → ${formatSI(first.p, 'W')} … ${formatSI(last.p, 'W')}` : '';
  return `${punkte.length} ${punkte.length === 1 ? 'Punkt' : 'Punkte'}${bereich}${k?.gueltig ? ` (${k.gueltig})` : ''}`;
}

/** Leistungskontrolle als Text, z. B. „E_p 4 µJ: Soll 2,1, P 1,19 W | …“. */
export function kontrolleText(list: readonly Leistungskontrolle[] | undefined, einheit?: string): string | undefined {
  const teile = (list ?? [])
    .map((c) =>
      [
        c.ePuls !== undefined ? `E_p ${formatSI(c.ePuls, 'J')}` : undefined,
        c.soll !== undefined ? `Soll ${formatNumber(c.soll)}${einheit ? ` ${einheit}` : ''}` : undefined,
        c.pGemessen !== undefined ? `P ${formatSI(c.pGemessen, 'W')}` : undefined,
      ]
        .filter(Boolean)
        .join(', '),
    )
    .filter(Boolean);
  return teile.length ? teile.join(' | ') : undefined;
}

/** Erwartete Leistung einer Kontrollmessung aus der Kurve (beim eingestellten Sollwert). */
export function erwarteteLeistung(k: Leistungskurve | undefined, soll: Num): Num {
  return k ? leistungBeiSoll(k.punkte, soll) : undefined;
}
