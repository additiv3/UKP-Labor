/** CSV-Hilfen (Trennzeichen „;“, Dezimalpunkt), gemeinsam für Logbuch-CSV und Parameterplan. */

/** Zahl mit Dezimalpunkt, max. 10 signifikante Stellen, ohne Exponent bei üblichen Größen. */
export function csvNumber(x: number | undefined, scale = 1): string {
  if (x === undefined || !Number.isFinite(x)) return '';
  const v = Number((x * scale).toPrecision(10));
  const s = String(v);
  if (!/e/i.test(s)) return s;
  // sehr kleine/große Werte: ausgeschrieben, damit Excel/pandas es sicher lesen
  return v.toFixed(Math.min(20, Math.max(0, -Math.floor(Math.log10(Math.abs(v))) + 9))).replace(/\.?0+$/, '');
}

/** Feld quoten, wenn nötig (Trennzeichen, Anführungszeichen, Zeilenumbruch). */
export function csvField(s: string | undefined): string {
  const t = s ?? '';
  return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/** Byte Order Mark: Excel erkennt damit UTF-8. */
export const BOM = '﻿';

/** CSV-Text aus Kopf und Zeilen: UTF-8 mit BOM, Zeilenende CRLF (Excel), Felder gequotet. */
export function csvText(kopf: readonly string[], zeilen: readonly (readonly string[])[]): string {
  const lines = [kopf.join(';'), ...zeilen.map((z) => z.map(csvField).join(';'))];
  return `${BOM}${lines.join('\r\n')}\r\n`;
}
