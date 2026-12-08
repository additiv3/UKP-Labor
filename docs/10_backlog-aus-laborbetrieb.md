# Backlog aus dem Laborbetrieb

Anpassungen, die sich bei der Nutzung ergeben haben. Beim nächsten Arbeiten mit Claude Code abarbeiten,
erledigte Punkte mit Datum abhaken. Stand: 20261125, abgearbeitet 20261126 (App 0.12.0, Datenschema 4, Formelversion 1.2).

## Fehler

- [x] **Versuchs-ID folgt nicht der Versuchsart.** _(erledigt 20261126)_ Neuer Versuch in Reihe K → ID wird mit der Standard-Art der Reihe
      (SPOT) erzeugt; wird die Art danach auf PWR geändert, bleibt `K-SPOT-…`. Ergebnis: `K-SPOT-002` (gelöscht) und
      `K-SPOT-003` (Art PWR) statt `K-PWR-001`. Gewünscht: Solange `idFixiert` false ist, wird die ID bei Änderung von
      Art oder Reihe neu vergeben (`nextVersuchsId`); nach dem Fixieren nie. Alternativ: Art im Anlegen-Dialog als
      Pflichtfeld vor dem Erzeugen der ID. Test ergänzen.
      → Umgesetzt: ID folgt Art/Reihe bis zum ersten Export (`autoVersuchsId`), Rückfrage bei Erwähnungen in Notizen/Bezügen,
      Hinweis „ID angepasst“. Alte IDs (vor 0.11) bleiben. Tests in `src/core/logbook.test.ts`.
- [x] **Probenfeld ohne Prüfung.** _(erledigt 20261126)_ Eingegeben wurde `FO2` (Buchstabe O) statt `F02`. Muster `^F\d{2}$` prüfen bzw.
      Vorschlag des nächsten freien Feldes der Probe.
      → Eingabe wird vereinheitlicht (FO2 → F02, F3 → F03), Warnung außerhalb F01 … F99 und bei doppelt belegtem Feld,
      Knopf „Nächstes freies: F04“.
- [x] **Probendicke/Einheit unklar.** _(erledigt 20261126)_ FS-001 steht mit `dicke = 4.8e-06` (m) im Export, real ca. 2 mm. Einheit am
      Eingabefeld anzeigen (mm) und unplausible Werte (< 10 µm) warnen.
      → Eingabe standardmäßig in mm mit Anzeige des Werts, Warnung < 10 µm bzw. > 100 mm, ⚠︎ in der Probenliste.
      FS-001 bitte in der App korrigieren (steht weiter mit 4,8 µm drin).

## Erweiterungen

- [x] **Pulspicker-Teiler** als eigenes Feld _(erledigt 20261126)_ (ganzzahlig ≥ 1). f_rep bleibt die Grundfrequenz der Quelle (Limits
      prüfen gegen diese), effektive Frequenz f_eff = f_rep / Teiler geht in Pulsabstand, P_avg, N_eff, Wärme-Hinweise.
      Anlass: B1-THR-002 mit 10 kHz (300 kHz / 30) ließ sich nicht eintragen, weil 10 kHz unter f_rep,min liegt.
      CSV-Export: Spalten `ppTeiler`, `fEff_kHz`. Schema-Version + Migration.
      → Feld im Versuch und im Rechner, Formelversion 1.2 (P_avg gilt nach dem Pulspicker, P_max gegen E_p · f_rep), Kachel
      f_eff mit Pulsperiode, Matrixachse, Schema 4. B1-THR-002: f_rep = 300 kHz, Teiler 30 eintragen.
- [x] **Punktraster / Parameterraster beschreiben** _(erledigt 20261126)_ statt nur in der Bemerkung: je Achse (x, y) Parameter, Startwert,
      Schrittweite Δ, Anzahl, Rasterabstand; dazu Anzahl Kopien. Beispiel B1-THR-001: x = E 4…40 µJ (Δ4, 10×),
      y = Wiederholung (5×), Pitch 100 µm. Pulszahl je Punkt N als Rasterachse möglich.
      → Abschnitt „Raster“ im Versuch (x/y: Größe, Start, Δ, Anzahl, Pitch; Kopien), Kurztext in Druck und CSV (`raster`).
- [x] **w₀-Quelle „übernommen“** _(erledigt 20261126)_ (von Kollegen/aus Vorversuch) als eigene Option. Aktuell landet so etwas als
      „gemessen“ oder „geschätzt“, Beispiel K-SPOT-003: Quelle „gemessen“, Beleg „vom Kollegen übernommen“.
      Bei Art PWR w₀-Felder ausblenden oder optional.
      → Quelle „übernommen (Kollege/Vorversuch)“ mit Beleg als Freitext; PWR siehe `brauchtW0` unten. K-SPOT-003 in der App
      auf „übernommen“ umstellen.
- [x] **Bezug auf Kalibrierversuche** _(erledigt 20261126)_: Feld „Bezug“ (Versuchs-IDs), z. B. B1-THR-001 → K-PWR-001 (Leistungskurve).
      → Feld „Bezug auf Versuche“ (Links, Vorschläge PWR/SPOT zuerst), Rückverweis „Verwendet von …“, CSV `bezug`.
- [x] **Felder für Art PWR** _(erledigt 20261126)_: Messgerät, Messort (vor/nach Scanner, defokussiert), Sollgröße (Motorspannung,
      %-Sollwert), Datei der Kurve.
      → Abschnitt „Leistungsmessung“ (Messgerät als Komponente und/oder Freitext, Messort, Sollgröße, Sollwerte, Datei der
      Kurve), gesteuert über die Art-Einstellung „Felder der Leistungsmessung“ (Seed PWR an). CSV `messgeraet`, `messort`,
      `sollgroesse`, `sollwerte`, `kurvenDatei`.
- [x] **w₀ bewusst leer lassen können** _(erledigt 20261126)_ (Anlass K-PWR-001, 20261126). Wird ein Strahlengang gewählt, belegt die App
      w₀ vor; bei Leistungsmessungen u. ä. ist w₀ aber sinnlos und verfälscht abgeleitete Werte (F₀, z_R).
      Lösung (umsetzen):
      1. Versuchsart erhält Einstellung `braucht_w0` (Standard true; Seed PWR = false, CUT/ABL/THR/SPOT = true).
         Bei false: w₀-Block eingeklappt, keine Vorbelegung, keine abgeleiteten Fluenz-/Kaustikwerte.
      2. Zusätzlich je Versuch Schalter „w₀ nicht angeben“ (speichert `w0Quelle = 'keine'`, w0 undefined). Solange er an
         ist, überschreibt ein Wechsel von Strahlengang/Optik w₀ nicht. Ausschalten → Vorbelegung wie bisher.
      3. Export: `w0Quelle = keine` in CSV/JSON; Import alter Daten unverändert. Tests für Vorbelegung und Schalter.
      → Wie beschrieben umgesetzt (`brauchtW0` an der Versuchsart, Migration 3 → 4 setzt PWR = false; Schalter „w₀ nicht
      angeben“). K-PWR-001: Schalter einschalten, dann ist das vorbelegte w₀ weg.

## Stand 20261208 (aus den Einträgen abgeleitet, umgesetzt in App 0.13.0, Datenschema 5, Formelversion 1.3)

- [x] **Mehrere Teilfelder je Versuch** _(erledigt 20261208)_: B2-ABL-001 hatte Teilfelder mit eigenen festen Werten (z. B. A
      mit N = 1, D1 mit Quadraten 0,4 mm und E × Δx = h); das eine Raster aus 0.12 reichte nicht.
      → Teilfelder mit Objekt, festen Werten, Achsen (auch Wertelisten), Kopien und Lage; Migration Raster → Teilfeld t1.
- [x] **Parameterplan in der App statt im Python-Skript** _(erledigt 20261208)_: Pläne wurden außerhalb erzeugt
      (`…_tabelle_parameter.csv`).
      → Plan-Vorschau, CSV mit gleichem Dateinamen, Laborblatt zum Drucken (Referenzwerte D1 in `04_formeln.md`).
- [x] **Schraffur als Freitext** _(erledigt 20261208)_: Winkel, Richtung, Kreuzschraffur und Skywriting standen in der Bemerkung.
      → Eigene Felder im Abschnitt Scan, Kurztext in CSV und Druck.
- [x] **Platzhalter blieben stehen** _(erledigt 20261208)_: In Bemerkungen standen noch `<Motorspannung>` o. Ä.
      → Vorlagen je Versuchsart, Warnung bei offenen Platzhaltern, ⚠︎ in der Liste, Filter „offen“.
- [x] **Leistung über die Kurve K-PWR-001 eingestellt** _(erledigt 20261208)_: Sollwert wurde von Hand aus der Kurve gelesen.
      → Stützpunkte im PWR-Versuch, Sollwert für E_p im Versuch, Plan und Rechner; Leistungskontrolle im Tages-Check.
- [x] **Fokus z₀ und Marken nicht erfasst** _(erledigt 20261208)_ → Tages-Check (Fokus z₀, Marken, Kontrollmessungen).
- [x] **Wärme bei hoher Frequenz einschätzen** _(erledigt 20261208)_ (z. B. B1-THR-002 mit Pulspicker 300 kHz / 30)
      → modellfreie Wärmewerte mit κ aus dem Werkstoff (c_p neu); Akkumulationsmodell erst nach Quellenprüfung (0.14).
