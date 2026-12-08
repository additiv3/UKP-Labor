import { useState } from 'react';
import {
  SCHRAFFUR_FUELLUNGEN,
  SCHRAFFUR_RICHTUNGEN,
  type Kalibrierung,
  type Leistungskontrolle,
  type Schraffur,
  type SchraffurFuellung,
  type SchraffurRichtung,
  type TagesCheck,
} from '../../data/types';
import { FUELLUNG_LABEL, RICHTUNG_LABEL, cleanSchraffur } from '../../core/teilfelder';
import { erwarteteLeistung, sollwert, type Leistungskurve } from '../../core/leistungskurve';
import { abweichung, kalibrierPunkte, kurveSteigend } from '../../core/physics/kalibrierung';
import { parsePairs } from '../../core/pairs';
import { formatNumber, formatSI } from '../../core/physics/units';
import { NumberInput } from '../../components/NumberInput';
import { SelectField, TextArea, TextField } from '../../components/fields';

/** Abweichung, ab der die Leistungskontrolle gelb markiert wird. */
export const KONTROLLE_TOLERANZ = 0.05;

// ---------------------------------------------------------------- Schraffur

/** Schraffur (Hatch-Strategie) als Felder statt Freitext. Leere Angaben werden nicht gespeichert. */
export function SchraffurFields({ value, onChange }: { value: Schraffur | undefined; onChange: (s: Schraffur | undefined) => void }) {
  const s = value ?? {};
  const set = (patch: Partial<Schraffur>) => onChange(cleanSchraffur({ ...s, ...patch }));
  return (
    <>
      <h3 className="group-title">Schraffur (Flächenabtrag)</h3>
      <div className="two-col">
        <NumberInput label="Schraffurwinkel" symbol="α" quantity="angle" allowNegative value={s.winkel} placeholder="0" onChange={(winkel) => set({ winkel })} />
        <SelectField<SchraffurRichtung>
          label="Richtung"
          empty="–"
          value={s.richtung}
          options={SCHRAFFUR_RICHTUNGEN.map((k) => [k, RICHTUNG_LABEL[k]] as const)}
          onChange={(richtung) => set({ richtung })}
        />
        <NumberInput
          label="Winkelversatz je Überfahrt"
          quantity="angle"
          allowNegative
          value={s.winkelversatz}
          placeholder="0"
          hint="z. B. 90° = Kreuzschraffur"
          onChange={(winkelversatz) => set({ winkelversatz })}
        />
        <SelectField<SchraffurFuellung>
          label="Füllung/Kontur"
          empty="–"
          value={s.fuellung}
          options={SCHRAFFUR_FUELLUNGEN.map((k) => [k, FUELLUNG_LABEL[k]] as const)}
          onChange={(fuellung) => set({ fuellung })}
        />
        <TextField label="Skywriting" value={s.skywriting} placeholder="z. B. Modus 2, aus" onChange={(skywriting) => set({ skywriting })} />
        <TextField
          label="Weitere Einstellungen"
          value={s.sonstiges}
          placeholder="z. B. Diffusionsfaktor 1, Sprungverzögerung 100 µs"
          onChange={(sonstiges) => set({ sonstiges })}
        />
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Leistungskurve

function cleanKalibrierung(k: Kalibrierung): Kalibrierung | undefined {
  const out: Kalibrierung = { punkte: k.punkte };
  if (k.einheit?.trim()) out.einheit = k.einheit;
  if (k.gueltig?.trim()) out.gueltig = k.gueltig;
  return out.punkte.length || out.einheit || out.gueltig ? out : undefined;
}

const P_EINHEITEN = [
  ['W', 1],
  ['mW', 1e-3],
] as const;

/**
 * Stützpunkte der Leistungskurve eines PWR-Versuchs: Paare „Sollwert; P“ einfügen (z. B. aus Excel), Tabelle mit E_p bei f_K.
 * Ausnahme von „keine Messwerte in der App“ (CLAUDE.md, Regel 2).
 */
export function KalibrierungEditor(p: {
  value: Kalibrierung | undefined;
  onChange: (k: Kalibrierung | undefined) => void;
  /** Hz — f_eff dieses Versuchs = Frequenz der Kurve */
  fKurve: number | undefined;
  einheitVorschlag?: string;
}) {
  const [text, setText] = useState('');
  const [pEinheit, setPEinheit] = useState<'W' | 'mW'>('W');
  const k = p.value;
  const punkte = kalibrierPunkte(k?.punkte);
  const parsed = text.trim() ? parsePairs(text) : undefined;
  const set = (patch: Partial<Kalibrierung>) => p.onChange(cleanKalibrierung({ punkte: k?.punkte ?? [], ...k, ...patch }));
  const faktor = P_EINHEITEN.find(([u]) => u === pEinheit)![1];
  const einheit = k?.einheit ?? p.einheitVorschlag;

  return (
    <>
      <h3 className="group-title">Leistungskurve (Stützpunkte)</h3>
      <p className="muted small">
        Ausnahme von „keine Messwerte in der App“: Die Stützpunkte Sollwert → P_avg dienen nur dazu, eine Ziel-Pulsenergie in den
        Sollwert umzurechnen (linear interpoliert, nicht extrapoliert). Maßgeblich bleibt die Datei der Kurve. Versuche, die unter
        „Bezug“ auf diesen Versuch verweisen, zeigen den Sollwert an.
      </p>
      <div className="two-col">
        <TextField
          label="Einheit des Sollwerts"
          value={k?.einheit}
          placeholder={p.einheitVorschlag ? `z. B. ${p.einheitVorschlag}` : 'z. B. V, %'}
          onChange={(einheit) => set({ einheit })}
        />
        <TextField label="Gültig für" value={k?.gueltig} placeholder="z. B. Preset 80 W, 300 kHz, 290 fs" onChange={(gueltig) => set({ gueltig })} />
      </div>
      <TextArea
        label="Stützpunkte einfügen (ersetzt die Tabelle)"
        rows={4}
        value={text}
        placeholder={'Sollwert; P je Zeile, z. B.\n1,0; 0,12\n1,5; 0,48\n2,0; 1,10'}
        hint="Aus Excel kopieren oder tippen: zwei Spalten, getrennt durch Tab, „;“ oder Leerzeichen. Kopfzeile wird übersprungen."
        onChange={(v) => setText(v ?? '')}
      />
      <div className="row wrap">
        <SelectField<'W' | 'mW'> label="P in" value={pEinheit} options={P_EINHEITEN.map(([u]) => [u, u] as const)} onChange={(u) => u && setPEinheit(u)} />
        <button
          type="button"
          className="btn btn-small"
          disabled={!parsed?.pairs.length}
          onClick={() => {
            if (!parsed?.pairs.length) return;
            if (punkte.length && !window.confirm(`${punkte.length} vorhandene Stützpunkte durch ${parsed.pairs.length} neue ersetzen?`)) return;
            set({ punkte: parsed.pairs.map(([soll, pw]) => ({ soll, p: pw * faktor })) });
            setText('');
          }}
        >
          Übernehmen{parsed?.pairs.length ? ` (${parsed.pairs.length} Paare)` : ''}
        </button>
        {punkte.length > 0 && (
          <button
            type="button"
            className="btn btn-small btn-danger"
            onClick={() => window.confirm('Alle Stützpunkte entfernen?') && set({ punkte: [] })}
          >
            Stützpunkte entfernen
          </button>
        )}
      </div>
      {parsed && parsed.invalidLines.length > 0 && <p className="field-warn">Nicht lesbar: Zeile {parsed.invalidLines.join(', ')}</p>}
      {punkte.length > 0 && (
        <div className="table-wrap mt">
          <table className="report">
            <thead>
              <tr>
                <th>Sollwert{einheit ? ` [${einheit}]` : ''}</th>
                <th>P_avg</th>
                <th>E_p bei {p.fKurve !== undefined ? formatSI(p.fKurve, 'Hz') : 'f_K'}</th>
              </tr>
            </thead>
            <tbody>
              {punkte.map((q) => (
                <tr key={q.soll}>
                  <th>{formatNumber(q.soll)}</th>
                  <td>{formatSI(q.p, 'W')}</td>
                  <td>{p.fKurve ? formatSI(q.p / p.fKurve, 'J') : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {punkte.length >= 2 && !kurveSteigend(punkte) && (
        <p className="field-warn">Die Leistung steigt nicht durchgehend mit dem Sollwert – ein Sollwert aus E_p ist dann nicht eindeutig.</p>
      )}
      {punkte.length > 0 && p.fKurve === undefined && <p className="field-hint">Für E_p bitte f_rep (und ggf. den Pulspicker-Teiler) eintragen.</p>}
    </>
  );
}

// ---------------------------------------------------------------- Tages-Check

function cleanTagesCheck(t: TagesCheck): TagesCheck | undefined {
  const out = Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0))) as TagesCheck;
  return Object.keys(out).length ? out : undefined;
}

const pctSigned = (x: number) => `${x > 0 ? '+' : ''}${formatNumber(x * 100, 3)} %`;

/** Tages-Check: Fokuslage der Achse, Marken und Leistungskontrolle gegen die Kurve aus dem Bezug. */
export function TagesCheckFields(p: {
  value: TagesCheck | undefined;
  onChange: (t: TagesCheck | undefined) => void;
  kurve?: Leistungskurve;
  /** J — Vorbelegung neuer Kontrollzeilen (E_p des Versuchs) */
  ePulsVorschlag?: number;
}) {
  const [units, setUnits] = useState<Record<string, string>>({});
  const t = p.value ?? {};
  const set = (patch: Partial<TagesCheck>) => p.onChange(cleanTagesCheck({ ...t, ...patch }));
  const kontrolle = t.kontrolle ?? [];
  const setK = (i: number, patch: Partial<Leistungskontrolle>) => set({ kontrolle: kontrolle.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const { kurve } = p;
  const einheit = kurve?.einheit;
  return (
    <>
      <div className="two-col">
        <NumberInput
          label="Fokus z₀ (Achsposition)"
          quantity="length"
          unit={units.z0 ?? 'mm'}
          onUnitChange={(u) => setUnits((s) => ({ ...s, z0: u }))}
          allowNegative
          value={t.fokusZ0}
          hint="Achsposition z des Fokus an diesem Tag – nicht die Fokuslage des Versuchs."
          onChange={(fokusZ0) => set({ fokusZ0 })}
        />
        <TextField label="Fokus bestimmt mit" value={t.fokusNotiz} placeholder="z. B. Tagesroutine, Linienraster" onChange={(fokusNotiz) => set({ fokusNotiz })} />
      </div>
      <TextField label="Orientierungsmarken" value={t.marken} placeholder="z. B. L-Linien 20 µJ / 500 mm/s an den Ecken" onChange={(marken) => set({ marken })} />
      <h3 className="group-title">Leistungskontrolle</h3>
      <p className="muted small">
        {kurve
          ? `Erwartete Leistung aus der Kurve von ${kurve.versuch.versuchsId}; gelb ab ${formatNumber(KONTROLLE_TOLERANZ * 100)} % Abweichung.`
          : 'Steht unter „Bezug“ ein Versuch mit Leistungskurve, zeigt die App Sollwert, erwartete Leistung und Abweichung.'}
      </p>
      {kontrolle.map((c, i) => {
        const sollVorschlag = sollwert(kurve, c.ePuls);
        const pErw = erwarteteLeistung(kurve, c.soll ?? sollVorschlag);
        const abw = abweichung(c.pGemessen, pErw);
        const warn = abw !== undefined && Math.abs(abw) > KONTROLLE_TOLERANZ;
        return (
          <div key={i} className="kontrolle">
            <div className="two-col">
              <NumberInput label="Ziel-Pulsenergie" symbol="E_p" quantity="energy" value={c.ePuls} onChange={(ePuls) => setK(i, { ePuls })} />
              <NumberInput
                label={`Eingestellter Sollwert${einheit ? ` [${einheit}]` : ''}`}
                quantity="none"
                value={c.soll}
                hint={sollVorschlag !== undefined ? `laut Kurve ${formatNumber(sollVorschlag, 4)}${einheit ? ` ${einheit}` : ''}` : undefined}
                onChange={(soll) => setK(i, { soll })}
              />
              <NumberInput label="Gemessene Leistung" symbol="P" quantity="power" value={c.pGemessen} onChange={(pGemessen) => setK(i, { pGemessen })} />
            </div>
            <p className={`small${warn ? ' field-warn' : ''}`}>
              {pErw !== undefined ? `Erwartet ${formatSI(pErw, 'W')}` : kurve ? 'Sollwert außerhalb der Kurve' : ''}
              {abw !== undefined ? ` · Abweichung ${pctSigned(abw)}` : ''}{' '}
              <button type="button" className="link-btn" onClick={() => set({ kontrolle: kontrolle.filter((_, j) => j !== i) })}>
                Zeile entfernen
              </button>
            </p>
          </div>
        );
      })}
      <button type="button" className="btn btn-small" onClick={() => set({ kontrolle: [...kontrolle, p.ePulsVorschlag !== undefined ? { ePuls: p.ePulsVorschlag } : {}] })}>
        + Kontrollmessung
      </button>
    </>
  );
}
