/**
 * Exportformat ohne zod (Typen, Kennung, leere Daten). Getrennt von `schema.ts`, damit die Validierung (zod) erst beim
 * Import geladen wird und nicht im Start-Bundle landet.
 */
import type { SyncEntityMap, SyncTable } from '../../data/types';

export const APP_ID = 'ukp-labor';

export type ExportData = { [K in SyncTable]: SyncEntityMap[K][] };

export interface ExportFile {
  app: typeof APP_ID;
  schemaVersion: number;
  formelVersion: string;
  exportedAt: string;
  deviceId: string;
  deviceName?: string;
  data: ExportData;
}

export function emptyData(): ExportData {
  return { systems: [], components: [], materials: [], litValues: [], samples: [], versuchsarten: [], series: [], experiments: [], notes: [] };
}

export interface ValidationIssue {
  table: SyncTable | 'datei';
  index?: number;
  id?: string;
  message: string;
}

export interface ParseResult {
  file?: ExportFile;
  /** ungültige Datensätze werden übersprungen und hier gemeldet */
  issues: ValidationIssue[];
  /** fataler Fehler (Datei unbrauchbar) */
  fatal?: string;
}
