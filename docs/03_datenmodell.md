# 03 — Datenmodell

Alle Entitäten erben:
```ts
interface Base {
  id: string;          // UUID v4
  createdAt: string;   // ISO 8601
  updatedAt: string;   // ISO 8601, bei jeder Änderung setzen
  deleted?: boolean;   // Tombstone statt Löschen
  deviceId: string;    // Gerät der letzten Änderung
}
```
Zahlenwerte in SI. Optionale Felder sind `undefined`, wenn nicht angegeben.

## Anlage (`systems`)
`name`, `standort?`, `beschreibung?`, `notizen?`

## Komponente (`components`)
`systemId`, `typ`: `'laserquelle' | 'station' | 'optik' | 'scanner' | 'achsen' | 'strahlformung' | 'leistungsmesser' | 'messgeraet' | 'sonstiges'`,
`name`, `hersteller?`, `modell?`, `datenblatt?` (Pfad/Text), `notizen?`,
`status?`: `'betriebsbereit' | 'nicht-aufgebaut' | 'justage-noetig' | 'unbekannt'` (fehlt → unbekannt),
`params` (typabhängig):
- laserquelle: `wellenlaengen: Wellenlaenge[]`, `pMax?`, `ePulsMax?` (gesamt bzw. Grundwelle; gelten, wenn die
  Wellenlänge keinen eigenen Wert hat), `fRepMin?`, `fRepMax?`, `tauMin?`, `tauMax?`, `m2?`,
  `rohstrahlRadius?` (w_L am Ausgang bzw. an der Optik), `burst?: boolean`, `burstInfo?`, `belege?`
  - `Wellenlaenge`: `id` (innerhalb der Laserquelle stabil), `lambda?`, `bezeichnung?` (z. B. „Grundwelle“, „SHG“),
    `pMax?`, `ePulsMax?`, `m2?`, `notiz?`, `belege?`
- station (Bearbeitungsstation): `art?` (`'scanner' | 'schneidkopf' | 'feste-optik'`), `laserIds: string[]` (Laserquellen
  derselben Anlage), `strahlengaenge: Strahlengang[]`, `brennweite?`, `objektiv?` (Text), `feldgroesse?`, `belege?`
  - `Strahlengang`: `id`, `laserId?`, `wellenlaengeId?` (→ `Wellenlaenge.id`), `band?` (`'IR' | 'VIS' | 'UV'`, nur wenn λ
    nicht zugeordnet), `status?`, `w0?` (Fokusradius 1/e²), `notiz?`, `belege?`
- optik: `brennweite`, `typ?` ('f-theta' | 'linse' | 'objektiv'), `eingangsapertur?`, `w0Datenblatt?`, `feldgroesse?`, `belege?`
- scanner: `vMax?`, `feldgroesse?`, `apertur?`, `belege?`
- achsen: `anzahl?`, `verfahrwege?` (Text), `genauigkeit?`, `belege?`
- sonstige Typen: `freitext`

**Belege** (`belege?: Record<Feldname, { unbestaetigt?: boolean; quelle?: string }>`): Herkunft der Zahlenwerte des
umgebenden Objekts, z. B. `params.belege.pMax = { quelle: "Carbide_….pdf, S. 3" }`. `unbestaetigt: true` → Anzeige mit ⚠︎.
Leere Belege werden nicht gespeichert.

**Spektralbereich** (Übersicht, Spalten): aus λ abgeleitet, UV < 400 nm ≤ VIS < 780 nm ≤ IR; sonst `band` des Strahlengangs.

Seit Schema 2 (App 0.10). Schema 1 hatte `wellenlaengen: number[]`; Migration siehe `05_export-sync.md`.

## Werkstoff (`materials`)
`name`, `kurz` (für die Proben-ID, z. B. „Si“, „FS“), `klasse`, `bandluecke?` (eV), `brechungsindex?`, `dichte?`,
`waermeleitfaehigkeit?`, `schmelzTemp?`, `notizen?`, `seed?: boolean`; ab Schema 5 `waermekapazitaet?` (c_p in J/(kg·K)) und
`belege?` (Herkunft je Feldname wie bei Komponenten: `{ unbestaetigt?, quelle? }`). Aus λ_th, ρ und c_p berechnet die App
κ = λ_th / (ρ c_p) für die Wärmewerte (nicht gespeichert).

## Literaturwert (`litValues`)
`materialId`, `groesse`: `'Fth' | 'delta' | 'S' | 'sonstig'`, `wert`, `einheit`, `lambda?`, `tau?`, `nPulse?`,
`methode?`, `citekey` (Pflicht), `notiz?`

## Probe (`samples`)
`probenId` (Pflicht, eindeutig, z. B. „FS-001“), `materialId`, `bezeichnung?` (Freitext), `lieferant?`, `charge?`, `dicke?` (m;
Eingabe standardmäßig in mm, Warnung unter 10 µm bzw. über 100 mm),
`oberflaeche?`, `orientierung?`, `lagerort?`, `notiz?`

**Proben-ID** `<Werkstoffkürzel>-<NNN>`: beim Anlegen aus `material.kurz` vergeben (fortlaufend je Kürzel, gelöschte Proben
zählen mit), danach nie geändert — auch nicht, wenn sich das Kürzel des Werkstoffs ändert (dann nur ein Hinweis). Ohne Kürzel
kann keine Probe angelegt werden. Anzeige überall als `FS-001 · <Bezeichnung>`.

## Versuchsart (`versuchsarten`, ab Schema 3)
`kuerzel` (2–6 Zeichen, A–Z/0–9, ohne Bindestrich, eindeutig), `name`, `beschreibung?`, `seed?: boolean`,
ab Schema 4: `brauchtW0?: boolean` (fehlt → true; false → w₀-Block eingeklappt, keine w₀-Vorbelegung, keine
Fluenz-/Kaustikwerte), `leistungsmessung?: boolean` (zeigt die Felder `messung` im Versuch). Seed PWR: `brauchtW0 = false`,
`leistungsmessung = true` (Migration 3 → 4 setzt das auch in bestehenden Datenbanken, nur wenn noch nicht gesetzt).
Ab Schema 5: `vorlage?: string` — Startext der Bemerkung neuer Versuche dieser Art (auch beim Duplizieren). Platzhalter in
spitzen Klammern (`<Motorspannung>`, 1–40 Zeichen, ohne Zeilenumbruch, nicht mit Leerzeichen am Rand) gelten als offen; die
App warnt bei durchgeführten Versuchen, markiert sie in Listen und kann nach ihnen filtern. Seed-Arten bekommen eine Vorlage
(Migration 4 → 5, nur wenn `vorlage` fehlt; eine geleerte Vorlage wird als `''` gespeichert und bleibt leer).

Synchronisiert wie alle Entitäten (keine Einstellung), damit alle Geräte dieselbe Liste haben. Startliste mit festen UUIDs
(`5e3d0002-…`): `SPOT` Strahl-/Spotcharakterisierung · `PWR` Leistungs-/Pulsenergiemessung · `THR` Einzelkrater/Schwelle/
Inkubation · `ABL` Linien-/Flächenabtrag · `CUT` Trennen/Schneiden. Das Kürzel ist gesperrt, sobald ein Versuch (auch ein
gelöschter) die Art verwendet; löschen nur, wenn kein (nicht gelöschter) Versuch sie verwendet.

## Versuchsreihe (`series`)
`code` (z. B. „B1“, „K“, „V0“), `titel`, `ziel?`, `status`: `'geplant' | 'laufend' | 'abgeschlossen'`, `notizen?`,
`standardVersuchsartId?` (Art für neue Versuche; fehlt sie, fragt die App beim Anlegen)

## Versuch (`experiments`) — Kern des Logbuchs
```ts
{
  versuchsId: string;          // "B1-ABL-001" = <Reihe>-<Art>-<NNN>, eindeutig, ändert sich nie automatisch
  versuchsartId?: string;      // Pflicht für neue Versuche; fehlt bei Versuchen aus Schema ≤ 2
  idFixiert?: boolean;         // true nach Export bzw. Import → ID kann nicht mehr neu vergeben werden
  seriesId: string;
  datum: string;               // ISO-Datum
  systemId?: string; laserId?: string; optikId?: string; scannerId?: string;
  stationId?: string;          // Bearbeitungsstation (Komponente typ „station“)
  strahlengangId?: string;     // Strahlengang.id innerhalb der Station
  sampleId?: string; probenFeld?: string;  // Feld auf der Probe, Format F01 … F99 (Eingabe FO2 → F02)
  materialId?: string;
  params: {
    lambda?: number; tau?: number;
    pAvg?: number; ePuls?: number; fRep?: number;  // fRep = Grundfrequenz der Quelle
    ppTeiler?: number;         // Pulspicker-Teiler (ganzzahlig ≥ 1, ab Schema 4): f_eff = fRep / ppTeiler
    burst?: { anzahl?: number; freq?: number; info?: string };  // ab anzahl ≥ 2: pAvg/ePuls gelten pro Burst
    transmission?: number;     // Abschwächung 0..1
    w0?: number;
    w0Quelle?: 'datenblatt' | 'berechnet' | 'd2' | 'gemessen' | 'uebernommen' | 'geschaetzt' | 'keine';
                               // uebernommen = von Kollegen/aus Vorversuch; keine = bewusst nicht angegeben (w0 leer)
    w0Beleg?: string;          // Versuchs-ID der Spotmessung (Art SPOT), Herkunft oder Freitext
    m2?: number; fokuslage?: number;  // z relativ zur Oberfläche, + = über der Oberfläche
    v?: number; pulsabstand?: number; hatch?: number;
    nPulse?: number; ueberfahrten?: number;
    teilfelder?: Teilfeld[];   // Teilfelder auf der Probe (ab Schema 5, ersetzt `raster` aus Schema 4)
    schraffur?: {              // Hatch-Strategie für Flächenabtrag (ab Schema 5)
      winkel?: number;         // Grad, 0° = Linien entlang x
      richtung?: 'uni' | 'bi'; winkelversatz?: number;  // Grad je Überfahrt (90 = Kreuz)
      fuellung?: 'fuellung' | 'kontur' | 'fuellung-kontur';
      skywriting?: string; sonstiges?: string;          // z. B. „Modus 2“, „Diffusionsfaktor 1“
    };
    strategie?: string; atmosphaere?: string; absaugung?: string;
  };
  bezug?: string[];            // Versuchs-IDs, auf die sich der Versuch stützt (z. B. K-PWR-001), ab Schema 4
  messung?: {                  // Aufbau einer Leistungsmessung (ab Schema 4); Messwerte bleiben in der Datei
    geraetId?: string; geraet?: string;   // Komponente (Leistungsmesskopf/Messgerät) bzw. Freitext
    ort?: 'vor-scanner' | 'nach-scanner' | 'defokussiert' | 'sonstig';
    sollgroesse?: string; sollwerte?: string;  // z. B. „Motorspannung“, „0–5 V, Δ 0,5 V“
    datei?: string;            // Datei der Kurve (Pfad/Name)
  };
  kalibrierung?: {             // Leistungskurve eines PWR-Versuchs (ab Schema 5), Ausnahme von Regel 2
    einheit?: string;          // Einheit des Sollwerts, z. B. „V“
    punkte: { soll: number; p: number }[];  // Sollwert → gemessene mittlere Leistung [W]
    gueltig?: string;          // z. B. „Preset 80 W, 300 kHz, 290 fs“
  };
  tagesCheck?: {               // Tages-Check (ab Schema 5)
    fokusZ0?: number;          // m — Achsposition z des Fokus an diesem Tag (nicht die Fokuslage des Versuchs)
    fokusNotiz?: string; marken?: string;
    kontrolle?: { ePuls?: number; soll?: number; pGemessen?: number }[];  // Leistungskontrolle
  };
  abgeleitet?: { formelVersion: string; werte: Record<string, number> };  // Snapshot
  bemerkung?: string;
  tags: string[];
  status: 'geplant' | 'durchgefuehrt' | 'verworfen';
}
```
**Versuchs-ID** `<Reihe>-<Art>-<NNN>` (z. B. `K-SPOT-001`, `V0-ABL-001`): NNN dreistellig, fortlaufend je Präfix
`<Reihe>-<Art>`. Gelöschte (Tombstone) und verworfene Versuche zählen mit, Konflikt-Suffixe (`-K1`) werden ignoriert — eine
Nummer wird nicht doppelt vergeben. Die ID entsteht beim Anlegen. **Ab 0.12:** Solange `idFixiert` nicht gesetzt ist, folgt sie
einem Wechsel von Reihe oder Art (`autoVersuchsId`: nächste freie Nummer des neuen Präfixes, z. B. `K-SPOT-003` → `K-PWR-001`),
aber nur, wenn die bisherige ID zum bisherigen Präfix passte (alte IDs wie `B1-Si-001` bleiben). Wird die ID in Notizen oder
im Bezug/Beleg anderer Versuche erwähnt, fragt die App vorher. Nach dem Fixieren ändert sie sich nie (dann Hinweis „ID passt
nicht zu Reihe/Art — bleibt bestehen“). Ein Wechsel des Werkstoffs ändert die ID nie. „ID neu vergeben“ gibt es zusätzlich per
Knopf mit Bestätigung, solange `idFixiert` nicht gesetzt ist. Neuer Versuch: Standard-Art der Reihe, sonst Abfrage;
Duplizieren und Matrix übernehmen die Art der Vorlage. Versuche vor 0.11 behalten ihre IDs (`B1-Si-001`).

**`idFixiert`** wird ohne neuen `updatedAt` gesetzt: beim JSON-/CSV-Export und beim Speichern des Hauptlogbuchs für alle
Versuche des Geräts, beim Import für alle Versuche der Datei. Grund: `createdAt > lastExportAt` hängt am einzelnen Gerät (ein
am iPhone exportierter Versuch sähe am Laptop „nicht exportiert“ aus) und an den Geräteuhren.

Regel: `ePuls` und `pAvg` sind über `f_eff = fRep / ppTeiler` gekoppelt (ohne Teiler `fRep`); die UI zeigt den jeweils
anderen Wert berechnet an, gespeichert wird, was der Nutzer eingegeben hat. `pAvg` ist die Leistung nach dem Pulspicker.
Grenzwerte f_rep,min/max gelten für `fRep`; P_max wird mit `E_p · fRep` verglichen.

**w₀-Vorbelegung** (Strahlengang): nur wenn die Art w₀ braucht und `w0Quelle ≠ 'keine'`; vorhandene Werte bleiben. Schalter
„w₀ nicht angeben“: setzt `w0Quelle = 'keine'` und entfernt `w0`/`w0Beleg`; ausschalten belegt w₀ wieder aus dem Strahlengang.
**Duplizieren/Matrix** übernehmen Teilfelder, Schraffur, Bezug und Messaufbau (nicht das Probenfeld, den Tages-Check und die
Leistungskurve — die gehören zum Versuchstag). Beim Duplizieren steht die Vorlage der Art in der Bemerkung.

### Teilfeld (ab Schema 5)
```ts
interface Teilfeld {
  id: string;                  // im Versuch eindeutig und stabil: t1, t2 …
  name?: string;               // Kurzname, z. B. „A“, „B1“, „D1“ (Teil der Objektnamen im Plan)
  objekt?: 'punkt' | 'linie' | 'flaeche';  // Einzelpunkt (Krater), Linie, Quadrat
  objektGroesse?: number;      // m — Linienlänge bzw. Kantenlänge
  fest?: Partial<Record<'ePuls'|'pAvg'|'transmission'|'nPulse'|'ueberfahrten'|'fokuslage'|'v'|'pulsabstand'|'hatch'|'ppTeiler', number>>;
  x?: RasterAchse; y?: RasterAchse; kopien?: number;   // Achse x = Spalten, y = Zeilen
  x0?: number; y0?: number;    // m — Lage des ersten Objekts (oben links) zum Nullpunkt
  kopienAbstand?: number;      // m — Versatz der Kopien in x
  notiz?: string;
}
// RasterAchse: parameter? ('ePuls'|'pAvg'|'transmission'|'nPulse'|'ueberfahrten'|'fokuslage'|'v'|'pulsabstand'|'hatch'|
//   'pulsabstandHatch'|'fRep'|'ppTeiler'|'wiederholung'|'sonstig'), name?, start?, schritt?, anzahl?, werte? (Liste, Vorrang),
//   abstand? (m) — Werte in SI
```
**Parameter eines Objekts** = Grundeinstellung des Versuchs ← feste Werte des Teilfelds ← Achswerte. E_p ersetzt P_avg (und
umgekehrt); ein gesetzter Pulsabstand (auch „Δx = h“, setzt Pulsabstand und Hatch) bestimmt v = Δx · f_eff; ein gesetztes v
entfernt einen festen Pulsabstand. Objektnamen `<Name>-Z<Zeile>-S<Spalte 2-stellig>`, mit Kopien `<Name>-K<k>-Z…-S…`. Die
Lage: x = x₀ + (k − 1) · Versatz + (s − 1) · Abstand x, y = y₀ − (z − 1) · Abstand y (fehlt ein nötiger Abstand → leer).
Höchstens 5000 Objekte je Plan. Migration 4 → 5: `params.raster` → `params.teilfelder = [{ id: 't1', …raster }]`.

## Notiz (`notes`)
`titel`, `inhalt` (Markdown), `datum`, `typ`: `'tagebuch' | 'notiz'`, `tags`, `links`: string[] (versuchsIds/seriesIds)

## Einstellungen (`settings`, Key-Value, nicht exportiert außer auf Wunsch)
`deviceId`, `deviceName`, `defaultSystemId`, `theme`, `lastExportAt`, `units`

## Dexie-Indizes (Vorschlag)
- experiments: `id, versuchsId, seriesId, datum, materialId, updatedAt, *tags`
- series: `id, code, updatedAt` · notes: `id, datum, updatedAt, *tags`
- components: `id, systemId, typ, updatedAt` · materials: `id, name, updatedAt` · samples: `id, probenId, materialId, updatedAt`
- versuchsarten: `id, kuerzel, updatedAt` · experiments zusätzlich `versuchsartId` (Schema 3)
- litValues: `id, materialId, updatedAt`
