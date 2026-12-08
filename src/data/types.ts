/**
 * Entitätstypen gemäß docs/03_datenmodell.md.
 * Alle Zahlenwerte in SI-Einheiten. Optionale Felder sind `undefined`, wenn nicht angegeben.
 */

export interface Base {
  /** UUID v4 */
  id: string;
  /** ISO 8601 */
  createdAt: string;
  /** ISO 8601, bei jeder Änderung setzen */
  updatedAt: string;
  /** Tombstone statt Löschen */
  deleted?: boolean;
  /** Gerät der letzten Änderung */
  deviceId: string;
}

// ---------------------------------------------------------------- Anlagen

export interface System extends Base {
  name: string;
  standort?: string;
  beschreibung?: string;
  notizen?: string;
}

export const COMPONENT_TYPES = [
  'laserquelle',
  'station',
  'optik',
  'scanner',
  'achsen',
  'strahlformung',
  'leistungsmesser',
  'messgeraet',
  'sonstiges',
] as const;
export type ComponentType = (typeof COMPONENT_TYPES)[number];

/** Betriebszustand einer Komponente oder eines Strahlengangs. Fehlt er, gilt „unbekannt“. */
export const BETRIEBS_STATUS = ['betriebsbereit', 'nicht-aufgebaut', 'justage-noetig', 'unbekannt'] as const;
export type BetriebsStatus = (typeof BETRIEBS_STATUS)[number];

/** Herkunft eines Zahlenwerts. */
export interface Beleg {
  /** true = Wert ist nicht durch Datenblatt/Messung bestätigt (Anzeige mit Symbol) */
  unbestaetigt?: boolean;
  /** z. B. „Carbide_….pdf, S. 3“ */
  quelle?: string;
}
/** Belege je Feldname des umgebenden Objekts (z. B. `pMax`). */
export type Belege = Record<string, Beleg>;

/** Spektralbereich, wenn keine genaue Wellenlänge bekannt ist bzw. als Gruppierung. */
export const BANDS = ['IR', 'VIS', 'UV'] as const;
export type Band = (typeof BANDS)[number];

/** Eine Wellenlänge einer Laserquelle (Grundwelle oder Harmonische) mit eigenen Grenzwerten. */
export interface Wellenlaenge {
  /** innerhalb der Laserquelle eindeutig, stabil (Verweis aus Strahlengängen) */
  id: string;
  /** m */
  lambda?: number;
  /** z. B. „Grundwelle“, „2. Harmonische (SHG)“ */
  bezeichnung?: string;
  /** W */
  pMax?: number;
  /** J */
  ePulsMax?: number;
  m2?: number;
  notiz?: string;
  belege?: Belege;
}

export interface LaserParams {
  wellenlaengen: Wellenlaenge[];
  /** W — gesamt bzw. Grundwelle; gilt, wenn die Wellenlänge keinen eigenen Wert hat */
  pMax?: number;
  /** J — gesamt bzw. Grundwelle */
  ePulsMax?: number;
  /** Hz */
  fRepMin?: number;
  fRepMax?: number;
  /** s (FWHM) */
  tauMin?: number;
  tauMax?: number;
  m2?: number;
  /** m — Strahlradius w_L am Ausgang bzw. an der Optik (1/e²) */
  rohstrahlRadius?: number;
  burst?: boolean;
  burstInfo?: string;
  belege?: Belege;
}

export const STATION_ARTEN = ['scanner', 'schneidkopf', 'feste-optik'] as const;
export type StationArt = (typeof STATION_ARTEN)[number];

/** Weg einer Wellenlänge einer Laserquelle zu einer Bearbeitungsstation. */
export interface Strahlengang {
  /** innerhalb der Station eindeutig */
  id: string;
  /** Komponenten-ID der Laserquelle */
  laserId?: string;
  /** `Wellenlaenge.id` der Laserquelle */
  wellenlaengeId?: string;
  /** Spektralbereich, falls die Wellenlänge nicht zugeordnet ist */
  band?: Band;
  status?: BetriebsStatus;
  /** m — Fokusradius (1/e²) an dieser Station */
  w0?: number;
  notiz?: string;
  belege?: Belege;
}

/** Bearbeitungsstation (Scanner, Schneidkopf, feste Optik) mit ihren Strahlengängen. */
export interface StationParams {
  art?: StationArt;
  /** zugeordnete Laserquellen (Komponenten-IDs derselben Anlage) */
  laserIds: string[];
  strahlengaenge: Strahlengang[];
  /** m */
  brennweite?: number;
  /** Objektiv bzw. Fokussieroptik als Text (Hersteller, Typ) */
  objektiv?: string;
  /** m (Kantenlänge) */
  feldgroesse?: number;
  belege?: Belege;
}

export type OptikTyp = 'f-theta' | 'linse' | 'objektiv';

export interface OptikParams {
  /** m — beim Anlegen noch leer */
  brennweite?: number;
  typ?: OptikTyp;
  /** m */
  eingangsapertur?: number;
  /** m */
  w0Datenblatt?: number;
  /** m (Kantenlänge) */
  feldgroesse?: number;
  belege?: Belege;
}

export interface ScannerParams {
  /** m/s */
  vMax?: number;
  /** m */
  feldgroesse?: number;
  /** m */
  apertur?: number;
  belege?: Belege;
}

export interface AchsenParams {
  anzahl?: number;
  verfahrwege?: string;
  /** m */
  genauigkeit?: number;
  belege?: Belege;
}

export interface FreitextParams {
  freitext?: string;
}

interface ComponentBase extends Base {
  systemId: string;
  name: string;
  hersteller?: string;
  modell?: string;
  /** Pfad/Text, keine Dateien */
  datenblatt?: string;
  notizen?: string;
  /** fehlt → „unbekannt“ */
  status?: BetriebsStatus;
}

export type Component =
  | (ComponentBase & { typ: 'laserquelle'; params: LaserParams })
  | (ComponentBase & { typ: 'station'; params: StationParams })
  | (ComponentBase & { typ: 'optik'; params: OptikParams })
  | (ComponentBase & { typ: 'scanner'; params: ScannerParams })
  | (ComponentBase & { typ: 'achsen'; params: AchsenParams })
  | (ComponentBase & {
      typ: 'strahlformung' | 'leistungsmesser' | 'messgeraet' | 'sonstiges';
      params: FreitextParams;
    });

// ---------------------------------------------------------------- Material

export const MATERIAL_CLASSES = [
  'halbleiter',
  'glas',
  'keramik',
  'metall',
  'polymer',
  'verbund',
] as const;
export type MaterialClass = (typeof MATERIAL_CLASSES)[number];

export interface Material extends Base {
  name: string;
  /** Kürzel für Versuchs-ID, z. B. „Si“, „FS“ */
  kurz: string;
  klasse: MaterialClass;
  /** eV */
  bandluecke?: number;
  brechungsindex?: number;
  /** kg/m³ */
  dichte?: number;
  /** W/(m·K) */
  waermeleitfaehigkeit?: number;
  /** K */
  schmelzTemp?: number;
  /** J/(kg·K) — spezifische Wärmekapazität c_p (ab Schema 5) */
  waermekapazitaet?: number;
  notizen?: string;
  /** Herkunft der Stoffdaten je Feldname (z. B. `waermekapazitaet`), ab Schema 5 */
  belege?: Belege;
  /** Teil der mitgelieferten Startbibliothek */
  seed?: boolean;
}

export type LitGroesse = 'Fth' | 'delta' | 'S' | 'sonstig';

export interface LitValue extends Base {
  materialId: string;
  groesse: LitGroesse;
  /** In SI (F_th: J/m², δ: m, S: dimensionslos); bei „sonstig“ unverändert in `einheit` */
  wert: number;
  /** Anzeigeeinheit (bei „sonstig“: freie Einheit) */
  einheit: string;
  /** m */
  lambda?: number;
  /** s */
  tau?: number;
  nPulse?: number;
  methode?: string;
  /** BibLaTeX-Citekey, Pflicht */
  citekey: string;
  notiz?: string;
}

export interface Sample extends Base {
  /** „FS-001“: `<Werkstoffkürzel>-<NNN>`, beim Anlegen vergeben, danach nie geändert */
  probenId: string;
  materialId: string;
  /** Freitext (Beschreibung) */
  bezeichnung?: string;
  lieferant?: string;
  charge?: string;
  /** m */
  dicke?: number;
  oberflaeche?: string;
  orientierung?: string;
  lagerort?: string;
  notiz?: string;
}

// ---------------------------------------------------------------- Logbuch

/** Versuchsart (Teil der Versuchs-ID), z. B. SPOT, ABL. Synchronisiert wie alle Entitäten. */
export interface Versuchsart extends Base {
  /** 2–6 Zeichen A–Z/0–9, eindeutig; gesperrt, sobald ein Versuch die Art verwendet */
  kuerzel: string;
  name: string;
  beschreibung?: string;
  /**
   * Braucht der Versuch einen Fokusradius w₀? Fehlt → true. Bei false (z. B. PWR) ist der w₀-Block eingeklappt, w₀ wird
   * nicht vorbelegt und Fluenz-/Kaustikwerte entfallen, solange kein w₀ eingetragen ist.
   */
  brauchtW0?: boolean;
  /** Zeigt die Felder der Leistungsmessung (Messgerät, Messort, Sollgröße, Kurvendatei). Fehlt → false. */
  leistungsmessung?: boolean;
  /**
   * Vorlage für die Bemerkung neuer Versuche dieser Art (ab Schema 5). Platzhalter in spitzen Klammern (`<Motorspannung>`)
   * gelten als offen, bis sie ersetzt sind; die App warnt bei durchgeführten Versuchen.
   */
  vorlage?: string;
  /** Teil der mitgelieferten Startliste */
  seed?: boolean;
}

export type SeriesStatus = 'geplant' | 'laufend' | 'abgeschlossen';

export interface Series extends Base {
  /** z. B. „B1“ */
  code: string;
  titel: string;
  ziel?: string;
  status: SeriesStatus;
  notizen?: string;
  /** Versuchsart für neue Versuche dieser Reihe */
  standardVersuchsartId?: string;
}

/**
 * Herkunft von w₀. „uebernommen“ = von Kollegen bzw. aus einem Vorversuch übernommen (Beleg als Freitext/Versuchs-ID),
 * „keine“ = bewusst nicht angegeben (w₀ bleibt leer und wird nicht vorbelegt, z. B. bei Leistungsmessungen).
 */
export const W0_QUELLEN = ['datenblatt', 'berechnet', 'd2', 'gemessen', 'uebernommen', 'geschaetzt', 'keine'] as const;
export type W0Quelle = (typeof W0_QUELLEN)[number];

/**
 * Parameter, die eine Rasterachse variieren kann (`wiederholung` = gleiche Einstellung mehrfach, `sonstig` = Freitext).
 * Ab Schema 5 auch Pulsabstand, Hatch, „Δx = h“ (beide gleich, v folgt aus f_eff) und Überfahrten.
 */
export const RASTER_PARAMETER = [
  'ePuls',
  'pAvg',
  'transmission',
  'nPulse',
  'ueberfahrten',
  'fokuslage',
  'v',
  'pulsabstand',
  'hatch',
  'pulsabstandHatch',
  'fRep',
  'ppTeiler',
  'wiederholung',
  'sonstig',
] as const;
export type RasterParameter = (typeof RASTER_PARAMETER)[number];

/** Eine Achse eines Punkt-/Parameterrasters auf der Probe. */
export interface RasterAchse {
  parameter?: RasterParameter;
  /** Name der Größe bei `sonstig` */
  name?: string;
  /** Startwert in SI der Größe (bei `sonstig` ohne Einheit) */
  start?: number;
  /** Schrittweite Δ in SI (negativ = absteigend) */
  schritt?: number;
  /** Anzahl Punkte entlang der Achse */
  anzahl?: number;
  /** Werteliste in SI statt Start/Δ/Anzahl (z. B. N = 1, 2, 5, 10), ab Schema 5; hat Vorrang */
  werte?: number[];
  /** m — Abstand der Punkte (Pitch) */
  abstand?: number;
}

/** Punkt-/Parameterraster (z. B. x = E_p 4…40 µJ, y = Wiederholung 5×, Pitch 100 µm). */
export interface Raster {
  x?: RasterAchse;
  y?: RasterAchse;
  /** Anzahl Kopien des ganzen Rasters */
  kopien?: number;
}

/** Bearbeitetes Objekt je Rasterpunkt: Einzelpunkt (Krater), Linie oder Fläche (Quadrat mit Schraffur). */
export const TEILFELD_OBJEKTE = ['punkt', 'linie', 'flaeche'] as const;
export type TeilfeldObjekt = (typeof TEILFELD_OBJEKTE)[number];

/** Werte, die ein Teilfeld fest einstellen kann (überschreiben die Grundeinstellung des Versuchs). */
export const TEILFELD_FEST = ['ePuls', 'pAvg', 'transmission', 'nPulse', 'ueberfahrten', 'fokuslage', 'v', 'pulsabstand', 'hatch', 'ppTeiler'] as const;
export type TeilfeldFestKey = (typeof TEILFELD_FEST)[number];

/**
 * Teilfeld eines Versuchs auf der Probe (ab Schema 5, ersetzt `params.raster`): z. B. „A“ (N = 1, E 4…40 µJ × 5 Wdh.) oder
 * „D1“ (Quadrate 0,4 mm, E × Δx = h). Ein Versuch hat beliebig viele Teilfelder; die App erzeugt daraus den Parameterplan.
 */
export interface Teilfeld extends Raster {
  /** innerhalb des Versuchs eindeutig und stabil (`t1`, `t2` …) */
  id: string;
  /** Kurzname, z. B. „A“, „B1“, „D1“ (Teil der Objektnamen im Plan) */
  name?: string;
  objekt?: TeilfeldObjekt;
  /** m — Länge der Linie bzw. Kantenlänge des Quadrats */
  objektGroesse?: number;
  /** feste Werte dieses Teilfelds in SI (überschreiben die Grundeinstellung) */
  fest?: Partial<Record<TeilfeldFestKey, number>>;
  /** m — Lage des ersten Objekts (oben links) zum Nullpunkt, x nach rechts, y nach oben */
  x0?: number;
  y0?: number;
  /** m — Versatz der Kopien in x */
  kopienAbstand?: number;
  notiz?: string;
}

/** Schraffur (Hatch-Strategie) für Flächenabtrag, ab Schema 5. Winkel in Grad. */
export const SCHRAFFUR_RICHTUNGEN = ['uni', 'bi'] as const;
export type SchraffurRichtung = (typeof SCHRAFFUR_RICHTUNGEN)[number];
export const SCHRAFFUR_FUELLUNGEN = ['fuellung', 'kontur', 'fuellung-kontur'] as const;
export type SchraffurFuellung = (typeof SCHRAFFUR_FUELLUNGEN)[number];

export interface Schraffur {
  /** Grad (0° = Linien entlang x) */
  winkel?: number;
  richtung?: SchraffurRichtung;
  /** Grad je Überfahrt; 0 = kein Versatz */
  winkelversatz?: number;
  fuellung?: SchraffurFuellung;
  /** z. B. „Modus 2“, „aus“ */
  skywriting?: string;
  /** weitere Einstellungen der Scansoftware, z. B. „Diffusionsfaktor 1“ */
  sonstiges?: string;
}

export interface ExperimentParams {
  /** m */
  lambda?: number;
  /** s (FWHM) */
  tau?: number;
  /** W */
  pAvg?: number;
  /** J */
  ePuls?: number;
  /** Hz — Grundfrequenz der Quelle (Grenzwerte gelten für diese) */
  fRep?: number;
  /** Pulspicker-Teiler (ganzzahlig ≥ 1): f_eff = f_rep / Teiler; leer = 1 */
  ppTeiler?: number;
  burst?: { anzahl?: number; freq?: number; info?: string };
  /** Abschwächung 0..1 */
  transmission?: number;
  /** m */
  w0?: number;
  w0Quelle?: W0Quelle;
  /** Versuchs-ID der Spotmessung (Art SPOT), Herkunft („von … übernommen“) oder Freitext */
  w0Beleg?: string;
  m2?: number;
  /** m, z relativ zur Oberfläche, + = über der Oberfläche */
  fokuslage?: number;
  /** m/s */
  v?: number;
  /** m */
  pulsabstand?: number;
  /** m */
  hatch?: number;
  nPulse?: number;
  ueberfahrten?: number;
  /** Teilfelder auf der Probe mit Punkt-/Parameterraster (ab Schema 5; ersetzt `raster`) */
  teilfelder?: Teilfeld[];
  /** Schraffur für Flächenabtrag (ab Schema 5) */
  schraffur?: Schraffur;
  strategie?: string;
  atmosphaere?: string;
  absaugung?: string;
}

/** Ort der Leistungsmessung. */
export const MESSORTE = ['vor-scanner', 'nach-scanner', 'defokussiert', 'sonstig'] as const;
export type MessOrt = (typeof MESSORTE)[number];

/** Aufbau einer Leistungs-/Pulsenergiemessung (Art PWR u. ä.). Die Messwerte selbst bleiben in der Datei. */
export interface Messung {
  /** Komponente (Leistungsmesskopf/Messgerät) */
  geraetId?: string;
  /** Freitext (Typ, Seriennummer), wenn die Komponente nicht angelegt ist */
  geraet?: string;
  ort?: MessOrt;
  /** Sollgröße, z. B. „Motorspannung“, „%-Sollwert“ */
  sollgroesse?: string;
  /** eingestellte Sollwerte, z. B. „0–5 V, Δ 0,5 V“ */
  sollwerte?: string;
  /** Datei der Kurve (Pfad/Dateiname, keine Daten) */
  datei?: string;
}

/** Stützpunkt einer Leistungskurve: eingestellter Sollwert → gemessene mittlere Leistung. */
export interface KalibrierPunkt {
  /** Sollwert in der Einheit der Kurve (z. B. V) */
  soll: number;
  /** W */
  p: number;
}

/**
 * Leistungskurve (Kalibrierung) eines PWR-Versuchs, ab Schema 5. Ausnahme von „keine Messwerte in der App“: Die App rechnet
 * daraus den Sollwert für eine Ziel-Pulsenergie. Die Frequenz der Kurve ist f_eff des Versuchs (f_rep / Teiler).
 */
export interface Kalibrierung {
  /** Einheit des Sollwerts, z. B. „V“, „%“ */
  einheit?: string;
  punkte: KalibrierPunkt[];
  /** Gültigkeit, z. B. „Preset 80 W / 300 kHz / 290 fs“ */
  gueltig?: string;
}

/** Leistungskontrolle am Versuchstag (Stichprobe gegen die Kalibrierung). */
export interface Leistungskontrolle {
  /** J — Ziel-Pulsenergie (wie im Versuch eingegeben) */
  ePuls?: number;
  /** eingestellter Sollwert (Einheit der Kurve) */
  soll?: number;
  /** W — gemessene mittlere Leistung */
  pGemessen?: number;
}

/** Tages-Check eines Versuchs (ab Schema 5): Fokuslage der Achse, Marken, Leistungskontrolle. */
export interface TagesCheck {
  /** m — Achsposition z des Fokus am Versuchstag (Tagesroutine), nicht die Fokuslage relativ zur Oberfläche */
  fokusZ0?: number;
  /** z. B. „Tagesroutine, Linienraster“ */
  fokusNotiz?: string;
  /** Orientierungsmarken, z. B. „L-Linien 20 µJ / 500 mm/s“ */
  marken?: string;
  kontrolle?: Leistungskontrolle[];
}

export type ExperimentStatus = 'geplant' | 'durchgefuehrt' | 'verworfen';

export interface Experiment extends Base {
  /** „B1-ABL-001“: `<Reihe>-<Art>-<NNN>`, eindeutig, ändert sich nie automatisch */
  versuchsId: string;
  /** Pflicht für neue Versuche; fehlt bei Versuchen aus Schema ≤ 2 (UI fordert die Auswahl) */
  versuchsartId?: string;
  /**
   * true, sobald der Versuch das Gerät per Export verlassen hat oder per Import angekommen ist.
   * Danach kann die ID nicht mehr neu vergeben werden. Wird ohne neuen `updatedAt` gesetzt.
   */
  idFixiert?: boolean;
  seriesId: string;
  /** ISO-Datum */
  datum: string;
  systemId?: string;
  laserId?: string;
  optikId?: string;
  scannerId?: string;
  /** Bearbeitungsstation (Komponente typ „station“) */
  stationId?: string;
  /** `Strahlengang.id` innerhalb der Station */
  strahlengangId?: string;
  sampleId?: string;
  /** Feld/Position auf der Probe, z. B. „F03“ */
  probenFeld?: string;
  materialId?: string;
  params: ExperimentParams;
  /** Bezug auf andere Versuche (Versuchs-IDs), z. B. Kalibrierung K-PWR-001 */
  bezug?: string[];
  /** Aufbau der Leistungsmessung */
  messung?: Messung;
  /** Leistungskurve (nur bei Leistungsmessungen, ab Schema 5) */
  kalibrierung?: Kalibrierung;
  /** Tages-Check (ab Schema 5) */
  tagesCheck?: TagesCheck;
  /** Snapshot der abgeleiteten Werte */
  abgeleitet?: { formelVersion: string; werte: Record<string, number> };
  bemerkung?: string;
  tags: string[];
  status: ExperimentStatus;
}

// ---------------------------------------------------------------- Notizen

export type NoteType = 'tagebuch' | 'notiz';

export interface Note extends Base {
  titel: string;
  /** Markdown */
  inhalt: string;
  /** ISO-Datum */
  datum: string;
  typ: NoteType;
  tags: string[];
  /** versuchsIds / seriesIds */
  links: string[];
}

// ---------------------------------------------------------------- Einstellungen

export type Theme = 'dark' | 'light' | 'system';

/** Key-Value-Einstellungen (Tabelle `settings`), nicht Teil des Exports. */
export interface SettingsMap {
  deviceId: string;
  deviceName: string;
  defaultSystemId: string | undefined;
  theme: Theme;
  lastExportAt: string | undefined;
  units: Record<string, string>;
  /** Zuletzt verwendete Rechner-Eingaben (Struktur siehe features/calculator/state.ts) */
  calculator: unknown;
  /** Ordner des Hauptlogbuchs (FileSystemDirectoryHandle, nur Chrome/Edge am Laptop) */
  masterDir: unknown;
  /** Eingaben der Auswertehilfen (D²-Fit, Inkubation), siehe features/calculator/fits */
  fits: unknown;
  /** Letzter Abgleich mit dem Hauptlogbuch (ISO) */
  lastMasterSyncAt: string | undefined;
}
export type SettingKey = keyof SettingsMap;
export interface SettingRow<K extends SettingKey = SettingKey> {
  key: K;
  value: SettingsMap[K];
}

/** Synchronisierte Tabellen (Reihenfolge = Exportreihenfolge). */
export const SYNC_TABLES = [
  'systems',
  'components',
  'materials',
  'litValues',
  'samples',
  'versuchsarten',
  'series',
  'experiments',
  'notes',
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export interface SyncEntityMap {
  systems: System;
  components: Component;
  materials: Material;
  litValues: LitValue;
  samples: Sample;
  versuchsarten: Versuchsart;
  series: Series;
  experiments: Experiment;
  notes: Note;
}
