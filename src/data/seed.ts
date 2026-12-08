import type { Material, MaterialClass, Versuchsart } from './types';

/**
 * Startbibliothek: nur Werkstoffnamen, Kürzel und Klasse — bewusst KEINE Zahlenwerte (keine Werte ohne Quelle).
 *
 * Die UUIDs sind fest vergeben, damit die Seed-Werkstoffe auf allen Geräten dieselbe `id` haben und beim
 * Import-Merge nicht doppelt entstehen. `updatedAt` liegt in der Vergangenheit, damit jede Nutzeränderung gewinnt.
 */
export const SEED_TIMESTAMP = '2026-01-01T00:00:00.000Z';
export const SEED_DEVICE_ID = 'seed';

const SEED: ReadonlyArray<readonly [id: string, name: string, kurz: string, klasse: MaterialClass]> = [
  ['5e3d0001-0000-4000-8000-000000000001', 'Silizium', 'Si', 'halbleiter'],
  ['5e3d0001-0000-4000-8000-000000000002', 'Quarzglas', 'FS', 'glas'],
  ['5e3d0001-0000-4000-8000-000000000003', 'Borosilikatglas', 'BSG', 'glas'],
  ['5e3d0001-0000-4000-8000-000000000004', 'Saphir', 'Sap', 'keramik'],
  ['5e3d0001-0000-4000-8000-000000000005', 'Kupfer', 'Cu', 'metall'],
  ['5e3d0001-0000-4000-8000-000000000006', 'Al2O3-Keramik', 'Al2O3', 'keramik'],
  ['5e3d0001-0000-4000-8000-000000000007', 'Aluminiumnitrid', 'AlN', 'keramik'],
  ['5e3d0001-0000-4000-8000-000000000008', 'Siliziumkarbid', 'SiC', 'halbleiter'],
  ['5e3d0001-0000-4000-8000-000000000009', 'Galliumnitrid', 'GaN', 'halbleiter'],
  ['5e3d0001-0000-4000-8000-00000000000a', 'Polyimid', 'PI', 'polymer'],
  ['5e3d0001-0000-4000-8000-00000000000b', 'Epoxid-Moldmasse (EMC)', 'EMC', 'verbund'],
  ['5e3d0001-0000-4000-8000-00000000000c', 'Glas-Substrat', 'GlasSub', 'glas'],
];

export function seedMaterials(): Material[] {
  return SEED.map(([id, name, kurz, klasse]) => ({
    id,
    name,
    kurz,
    klasse,
    seed: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    deviceId: SEED_DEVICE_ID,
  }));
}

/**
 * Startliste der Versuchsarten (Teil der Versuchs-ID). Feste UUIDs wie bei den Werkstoffen, damit alle Geräte dieselben
 * Datensätze haben. Wird beim Anlegen der Datenbank und beim Upgrade auf Schema 3 angelegt (nur fehlende IDs).
 * Ab Schema 4: PWR braucht kein w₀ und zeigt die Felder der Leistungsmessung (Migration 3 → 4 setzt das auch bei
 * bestehenden Datenbanken). Ab Schema 5: Vorlage für die Bemerkung (Migration 4 → 5 setzt sie, wenn sie fehlt).
 */
export const SEED_ART_PWR_ID = '5e3d0002-0000-4000-8000-000000000002';

const SEED_ARTEN: ReadonlyArray<
  readonly [id: string, kuerzel: string, name: string, extra?: Pick<Versuchsart, 'brauchtW0' | 'leistungsmessung'>]
> = [
  ['5e3d0002-0000-4000-8000-000000000001', 'SPOT', 'Strahl-/Spotcharakterisierung'],
  [SEED_ART_PWR_ID, 'PWR', 'Leistungs-/Pulsenergiemessung', { brauchtW0: false, leistungsmessung: true }],
  ['5e3d0002-0000-4000-8000-000000000003', 'THR', 'Einzelkrater/Schwelle/Inkubation'],
  ['5e3d0002-0000-4000-8000-000000000004', 'ABL', 'Linien-/Flächenabtrag'],
  ['5e3d0002-0000-4000-8000-000000000005', 'CUT', 'Trennen/Schneiden'],
];

/**
 * Vorlagen für die Bemerkung (ab Schema 5). Platzhalter in spitzen Klammern gelten als offen, bis sie ersetzt sind.
 * Nur, was kein eigenes Feld hat (Tages-Check, Teilfelder, Schraffur und Messaufbau haben eigene Felder).
 */
export const SEED_VORLAGEN: Readonly<Record<string, string>> = {
  '5e3d0002-0000-4000-8000-000000000001': 'Methode: <Kaustik/D²/Kamera>\nAuswertung: <Ordner/Datei>',
  [SEED_ART_PWR_ID]: 'Preset: <Preset>\nAufwärmzeit: <min>\nAuswertung: <Datei>',
  '5e3d0002-0000-4000-8000-000000000003': 'Ziel: <Schwelle/Inkubation>\nMikroskop: <Gerät/Objektiv>\nAuswertung: <Ordner/Datei>',
  '5e3d0002-0000-4000-8000-000000000004': 'Ziel: <Abtragtiefe/Rauheit>\nMessgerät: <Gerät>\nAuswertung: <Ordner/Datei>',
  '5e3d0002-0000-4000-8000-000000000005': 'Ziel: <Schnitttiefe/Trennung>\nAuswertung: <Ordner/Datei>',
};

export function seedVersuchsarten(): Versuchsart[] {
  return SEED_ARTEN.map(([id, kuerzel, name, extra]) => ({
    id,
    kuerzel,
    name,
    ...extra,
    ...(SEED_VORLAGEN[id] !== undefined ? { vorlage: SEED_VORLAGEN[id] } : {}),
    seed: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    deviceId: SEED_DEVICE_ID,
  }));
}
