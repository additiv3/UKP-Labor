/**
 * Punkt-/Parameterraster (Teil eines Teilfelds): je Achse (x, y) eine variierte Größe mit Start, Schrittweite, Anzahl
 * (oder Werteliste) und Punktabstand, dazu die Anzahl Kopien. Reine Funktionen, Werte in SI.
 */
import type { Raster, RasterAchse, RasterParameter } from '../data/types';
import { formatIn, formatNumber, formatSI, type Quantity } from './physics/units';

/** Anzeige der Rasterparameter. `wiederholung` hat keine Werte (gleiche Einstellung mehrfach). */
export const RASTER_META: Record<RasterParameter, { label: string; symbol: string; quantity?: Quantity }> = {
  ePuls: { label: 'Pulsenergie', symbol: 'E_p', quantity: 'energy' },
  pAvg: { label: 'Mittlere Leistung', symbol: 'P_avg', quantity: 'power' },
  transmission: { label: 'Abschwächung', symbol: 'T', quantity: 'fraction' },
  nPulse: { label: 'Pulse pro Punkt', symbol: 'N', quantity: 'none' },
  ueberfahrten: { label: 'Überfahrten', symbol: 'N_ü', quantity: 'none' },
  fokuslage: { label: 'Fokuslage', symbol: 'z', quantity: 'length' },
  v: { label: 'Scangeschwindigkeit', symbol: 'v', quantity: 'velocity' },
  pulsabstand: { label: 'Pulsabstand (v folgt)', symbol: 'Δx', quantity: 'length' },
  hatch: { label: 'Hatch', symbol: 'h', quantity: 'length' },
  pulsabstandHatch: { label: 'Pulsabstand = Hatch (v folgt)', symbol: 'Δx = h', quantity: 'length' },
  fRep: { label: 'Repetitionsrate', symbol: 'f_rep', quantity: 'frequency' },
  ppTeiler: { label: 'Pulspicker-Teiler', symbol: 'N_PP', quantity: 'none' },
  wiederholung: { label: 'Wiederholung', symbol: 'Wdh.' },
  sonstig: { label: 'Sonstige Größe', symbol: '', quantity: 'none' },
};

/** Wert einer Rastergröße formatieren (mit Einheit). */
export function formatRasterWert(param: RasterParameter, x: number | undefined): string {
  const q = RASTER_META[param].quantity;
  if (x === undefined || q === undefined) return '–';
  switch (q) {
    case 'energy':
      return formatSI(x, 'J');
    case 'power':
      return formatSI(x, 'W');
    case 'frequency':
      return formatSI(x, 'Hz');
    case 'length':
      return formatSI(x, 'm');
    case 'fraction':
      return formatIn(x, 'fraction', '%');
    case 'velocity':
      return formatIn(x, 'velocity');
    default:
      return formatNumber(x);
  }
}

/** true, wenn die Achse eine Werteliste statt Start/Δ/Anzahl benutzt. */
export function hatListe(a: RasterAchse | undefined): boolean {
  return !!a?.werte && a.werte.length > 0;
}

/** Endwert einer Achse: letzter Listenwert bzw. Start + (Anzahl − 1) · Δ (gerundet auf 12 signifikante Stellen). */
export function rasterEnde(a: RasterAchse): number | undefined {
  if (hatListe(a)) return a.werte![a.werte!.length - 1];
  if (a.start === undefined || a.schritt === undefined || a.anzahl === undefined || a.anzahl < 1) return undefined;
  return Number((a.start + (Math.round(a.anzahl) - 1) * a.schritt).toPrecision(12));
}

/** Werte entlang einer Achse: Werteliste bzw. Start/Δ/Anzahl (leer, wenn etwas fehlt). */
export function rasterWerte(a: RasterAchse): number[] {
  if (hatListe(a)) return [...a.werte!];
  if (a.start === undefined || a.schritt === undefined || a.anzahl === undefined) return [];
  const n = Math.round(a.anzahl);
  return Array.from({ length: Math.max(0, n) }, (_, i) => Number((a.start! + i * a.schritt!).toPrecision(12)));
}

/** Anzahl Punkte entlang einer Achse (Liste bzw. Anzahl; fehlt sie, 1). */
export function achsenAnzahl(a: RasterAchse | undefined): number {
  if (hatListe(a)) return a!.werte!.length;
  return a?.anzahl !== undefined && a.anzahl >= 1 ? Math.round(a.anzahl) : 1;
}

/** true, wenn eine Achse irgendetwas angibt. */
export function achseBelegt(a: RasterAchse | undefined): a is RasterAchse {
  return !!a && Object.values(a).some((v) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0));
}

/** Gesamtzahl der Punkte (Anzahl x · Anzahl y · Kopien); fehlende Anzahl = 1. `undefined`, wenn nichts angegeben ist. */
export function rasterPunkte(r: Raster | undefined): number | undefined {
  if (!r || (!achseBelegt(r.x) && !achseBelegt(r.y))) return undefined;
  const kopien = r.kopien !== undefined && r.kopien >= 1 ? Math.round(r.kopien) : 1;
  return achsenAnzahl(r.x) * achsenAnzahl(r.y) * kopien;
}

/** Kurztext einer Achse, z. B. „E_p 4 µJ … 40 µJ (Δ 4 µJ, 10×), Abstand 100 µm“. */
export function rasterAchseText(a: RasterAchse): string {
  const param = a.parameter ?? 'sonstig';
  const meta = RASTER_META[param];
  const name = param === 'sonstig' ? (a.name?.trim() || 'Größe') : meta.symbol;
  const anz = hatListe(a) ? `${a.werte!.length}×` : a.anzahl !== undefined ? `${formatNumber(Math.round(a.anzahl))}×` : undefined;
  let werte: string;
  if (param === 'wiederholung') werte = [name, anz].filter(Boolean).join(' ');
  // Liste mit „/“ getrennt (Semikolon ist das CSV-Trennzeichen)
  else if (hatListe(a)) werte = `${name} ${a.werte!.map((x) => formatRasterWert(param, x)).join(' / ')} (${anz})`;
  else {
    const ende = rasterEnde(a);
    const bereich =
      a.start === undefined
        ? undefined
        : ende !== undefined && ende !== a.start
          ? `${formatRasterWert(param, a.start)} … ${formatRasterWert(param, ende)}`
          : formatRasterWert(param, a.start);
    const klammer = [a.schritt !== undefined ? `Δ ${formatRasterWert(param, a.schritt)}` : undefined, anz].filter(Boolean).join(', ');
    werte = [name, bereich, klammer ? `(${klammer})` : undefined].filter(Boolean).join(' ');
  }
  return a.abstand !== undefined ? `${werte}, Abstand ${formatSI(a.abstand, 'm')}` : werte;
}

/** Kurztext des ganzen Rasters, z. B. „x: E_p 4 µJ … 40 µJ (Δ 4 µJ, 10×), Abstand 100 µm · y: Wdh. 5× · 50 Punkte“. */
export function rasterText(r: Raster | undefined): string | undefined {
  if (!r) return undefined;
  const teile: string[] = [];
  if (achseBelegt(r.x)) teile.push(`x: ${rasterAchseText(r.x)}`);
  if (achseBelegt(r.y)) teile.push(`y: ${rasterAchseText(r.y)}`);
  if (r.kopien !== undefined && Math.round(r.kopien) > 1) teile.push(`${formatNumber(Math.round(r.kopien))} Kopien`);
  const n = rasterPunkte(r);
  if (n !== undefined && teile.length) teile.push(`${formatNumber(n)} Punkte`);
  return teile.length ? teile.join(' · ') : undefined;
}

/** Raster ohne leere Achsen; `undefined`, wenn nichts übrig bleibt (damit nichts Leeres gespeichert wird). */
export function cleanRaster(r: Raster | undefined): Raster | undefined {
  if (!r) return undefined;
  const clean = (a: RasterAchse | undefined) => {
    if (!a) return undefined;
    const o = Object.fromEntries(
      Object.entries(a).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)),
    ) as RasterAchse;
    return Object.keys(o).length ? o : undefined;
  };
  const out: Raster = {};
  const x = clean(r.x);
  const y = clean(r.y);
  if (x) out.x = x;
  if (y) out.y = y;
  if (r.kopien !== undefined) out.kopien = r.kopien;
  return Object.keys(out).length ? out : undefined;
}
