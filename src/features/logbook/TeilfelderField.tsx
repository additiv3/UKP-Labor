import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  RASTER_PARAMETER,
  TEILFELD_FEST,
  TEILFELD_OBJEKTE,
  type ExperimentParams,
  type RasterAchse,
  type RasterParameter,
  type Teilfeld,
  type TeilfeldFestKey,
  type TeilfeldObjekt,
} from '../../data/types';
import { RASTER_META, formatRasterWert, hatListe, rasterEnde, rasterWerte } from '../../core/raster';
import {
  OBJEKT_LABEL,
  buildPlanCsv,
  cleanTeilfeld,
  naechsterName,
  neueTeilfeldId,
  planDateiname,
  planZeit,
  teilfeldName,
  teilfeldText,
  versuchsPlan,
  type PlanZeile,
} from '../../core/teilfelder';
import { frequenzWeichtAb, sollwert, type Leistungskurve } from '../../core/leistungskurve';
import { formatIn, formatNumber, formatSI } from '../../core/physics/units';
import { NumberInput } from '../../components/NumberInput';
import { CheckField, NumberListField, SelectField, TextField } from '../../components/fields';
import { shareOrDownload } from '../settings/fileio';

/** Standard-Anzeigeeinheit je Größenart (Pitch in µm, Fokuslage in µm). */
const DEF_UNIT: Partial<Record<RasterParameter, string>> = { transmission: '%', fRep: 'kHz' };

const paramLabel = (k: RasterParameter) => (RASTER_META[k].symbol ? `${RASTER_META[k].label} (${RASTER_META[k].symbol})` : RASTER_META[k].label);

function AchseEditor({ titel, achse, onChange }: { titel: string; achse: RasterAchse | undefined; onChange: (a: RasterAchse) => void }) {
  const [units, setUnits] = useState<Record<string, string>>({});
  const a = achse ?? {};
  const param = a.parameter;
  const meta = param ? RASTER_META[param] : undefined;
  const set = (patch: Partial<RasterAchse>) => onChange({ ...a, ...patch });
  const ende = param ? rasterEnde(a) : undefined;
  const liste = hatListe(a);
  const unit = units.start ?? (param ? DEF_UNIT[param] : undefined);

  /** Zwischen Werteliste und Start/Δ/Anzahl umschalten; die Werte gehen dabei nicht verloren. */
  const toggleListe = (an: boolean) => {
    if (an) {
      const w = rasterWerte(a);
      onChange({ ...a, werte: w.length ? w : a.start !== undefined ? [a.start] : [], start: undefined, schritt: undefined, anzahl: undefined });
    } else {
      const w = a.werte ?? [];
      const gleich = w.length > 1 && w.every((x, i) => i === 0 || Math.abs(x - w[i - 1]! - (w[1]! - w[0]!)) <= 1e-9 * Math.max(Math.abs(x), 1e-30));
      onChange({
        ...a,
        werte: undefined,
        start: w[0],
        schritt: gleich ? Number((w[1]! - w[0]!).toPrecision(12)) : undefined,
        anzahl: w.length || undefined,
      });
    }
  };

  return (
    <fieldset className="field-group raster-achse">
      <legend>{titel}</legend>
      <div className="two-col">
        <SelectField<RasterParameter>
          label="Variiert"
          empty="–"
          value={param}
          options={RASTER_PARAMETER.map((k) => [k, paramLabel(k)] as const)}
          // Werte gehören zur Größe: beim Wechsel Start/Schritt/Liste leeren
          onChange={(v) => onChange({ ...a, parameter: v, start: undefined, schritt: undefined, werte: undefined, name: v === 'sonstig' ? a.name : undefined })}
        />
        {param === 'sonstig' && <TextField label="Name der Größe" value={a.name} placeholder="z. B. Spiralradius" onChange={(v) => set({ name: v })} />}
      </div>
      {meta?.quantity && <CheckField label="Werteliste (z. B. 1; 2; 5; 10) statt Start/Schritt" checked={liste} onChange={toggleListe} />}
      <div className="two-col">
        {meta?.quantity && liste && (
          <NumberListField
            key={`liste-${param}-${unit ?? ''}`}
            label="Werte"
            quantity={meta.quantity}
            unit={unit}
            value={a.werte ?? []}
            placeholder="z. B. 1; 2; 5; 10; 20"
            hint={`${a.werte?.length ?? 0} Werte, mit „;“ trennen`}
            onChange={(werte) => set({ werte })}
          />
        )}
        {meta?.quantity && !liste && (
          <>
            <NumberInput
              key={`start-${param}`}
              label="Start"
              quantity={meta.quantity}
              value={a.start}
              unit={unit}
              onUnitChange={(u) => setUnits((s) => ({ ...s, start: u, schritt: u }))}
              allowNegative={param === 'fokuslage'}
              onChange={(v) => set({ start: v })}
            />
            <NumberInput
              key={`schritt-${param}`}
              label="Schrittweite"
              symbol="Δ"
              quantity={meta.quantity}
              value={a.schritt}
              unit={units.schritt ?? unit}
              onUnitChange={(u) => setUnits((s) => ({ ...s, schritt: u }))}
              allowNegative
              hint={ende !== undefined && param ? `bis ${formatRasterWert(param, ende)}` : undefined}
              onChange={(v) => set({ schritt: v })}
            />
          </>
        )}
        {!liste && (
          <NumberInput
            label="Anzahl"
            quantity="none"
            value={a.anzahl}
            warn={a.anzahl !== undefined && (!Number.isInteger(a.anzahl) || a.anzahl < 1) ? 'Ganzzahl ≥ 1' : undefined}
            onChange={(v) => set({ anzahl: v })}
          />
        )}
        <NumberInput
          label="Abstand der Objekte (Pitch)"
          quantity="length"
          value={a.abstand}
          unit={units.abstand}
          onUnitChange={(u) => setUnits((s) => ({ ...s, abstand: u }))}
          onChange={(v) => set({ abstand: v })}
        />
      </div>
    </fieldset>
  );
}

/** Feste Werte eines Teilfelds: nur die gewählten Größen werden angezeigt. */
function FestEditor({ fest, onChange }: { fest: Teilfeld['fest']; onChange: (f: Teilfeld['fest']) => void }) {
  const [shown, setShown] = useState<TeilfeldFestKey[]>([]);
  const [units, setUnits] = useState<Record<string, string>>({});
  const keys = TEILFELD_FEST.filter((k) => fest?.[k] !== undefined || shown.includes(k));
  const frei = TEILFELD_FEST.filter((k) => !keys.includes(k));
  const set = (k: TeilfeldFestKey, v: number | undefined) => onChange({ ...fest, [k]: v });
  return (
    <>
      {keys.length > 0 && (
        <div className="two-col">
          {keys.map((k) => (
            <div key={k} className="fest-wert">
              <NumberInput
                label={RASTER_META[k].label}
                symbol={RASTER_META[k].symbol}
                quantity={RASTER_META[k].quantity ?? 'none'}
                value={fest?.[k]}
                unit={units[k] ?? DEF_UNIT[k]}
                onUnitChange={(u) => setUnits((s) => ({ ...s, [k]: u }))}
                allowNegative={k === 'fokuslage'}
                onChange={(v) => set(k, v)}
              />
              <button
                type="button"
                className="link-btn small"
                onClick={() => {
                  setShown((s) => s.filter((x) => x !== k));
                  set(k, undefined);
                }}
              >
                entfernen
              </button>
            </div>
          ))}
        </div>
      )}
      {frei.length > 0 && (
        <SelectField<TeilfeldFestKey>
          label="Festen Wert für dieses Teilfeld hinzufügen"
          empty="– Größe wählen –"
          value={undefined}
          options={frei.map((k) => [k, paramLabel(k)] as const)}
          hint="Überschreibt die Grundeinstellung oben, z. B. N = 1 nur in Teilfeld A."
          onChange={(k) => k && setShown((s) => [...s, k])}
        />
      )}
    </>
  );
}

const GROESSE_LABEL: Record<TeilfeldObjekt, string | undefined> = { punkt: undefined, linie: 'Linienlänge', flaeche: 'Kantenlänge' };

function TeilfeldEditor(p: {
  tf: Teilfeld;
  index: number;
  count: number;
  onChange: (tf: Teilfeld) => void;
  onMove: (dir: -1 | 1) => void;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const { tf, index } = p;
  const [units, setUnits] = useState<Record<string, string>>({});
  const set = (patch: Partial<Teilfeld>) => p.onChange(cleanTeilfeld({ ...tf, ...patch }));
  const len = (k: 'objektGroesse' | 'x0' | 'y0' | 'kopienAbstand', label: string, extra: { allowNegative?: boolean; hint?: string } = {}) => (
    <NumberInput
      label={label}
      quantity="length"
      value={tf[k]}
      unit={units[k] ?? 'mm'}
      onUnitChange={(u) => setUnits((s) => ({ ...s, [k]: u }))}
      allowNegative={extra.allowNegative}
      hint={extra.hint}
      onChange={(v) => set({ [k]: v })}
    />
  );
  const groesse = tf.objekt ? GROESSE_LABEL[tf.objekt] : undefined;
  return (
    <fieldset className="field-group teilfeld">
      <legend>Teilfeld {teilfeldName(tf, index)}</legend>
      <div className="row wrap teilfeld-tools">
        <button type="button" className="btn btn-small" disabled={index === 0} onClick={() => p.onMove(-1)} aria-label="Teilfeld nach oben">
          ↑
        </button>
        <button type="button" className="btn btn-small" disabled={index === p.count - 1} onClick={() => p.onMove(1)} aria-label="Teilfeld nach unten">
          ↓
        </button>
        <button type="button" className="btn btn-small" onClick={p.onCopy}>
          Kopieren
        </button>
        <button type="button" className="btn btn-small btn-danger" onClick={p.onRemove}>
          Entfernen
        </button>
      </div>
      <div className="two-col">
        <TextField label="Kurzname" value={tf.name} placeholder={`z. B. ${index === 0 ? 'A' : 'D1'}`} hint="Teil der Objektnamen (D1-Z1-S01)" onChange={(v) => set({ name: v })} />
        <SelectField<TeilfeldObjekt>
          label="Objekt je Rasterpunkt"
          empty="–"
          value={tf.objekt}
          options={TEILFELD_OBJEKTE.map((k) => [k, OBJEKT_LABEL[k]] as const)}
          onChange={(v) => set({ objekt: v, objektGroesse: v === 'punkt' ? undefined : tf.objektGroesse })}
        />
        {groesse && len('objektGroesse', groesse)}
      </div>
      <h3 className="group-title">Feste Werte</h3>
      <FestEditor fest={tf.fest} onChange={(fest) => set({ fest })} />
      <AchseEditor titel="Achse x (Spalten)" achse={tf.x} onChange={(x) => set({ x })} />
      <AchseEditor titel="Achse y (Zeilen)" achse={tf.y} onChange={(y) => set({ y })} />
      <div className="two-col">
        <NumberInput
          label="Kopien"
          quantity="none"
          placeholder="1"
          value={tf.kopien}
          warn={tf.kopien !== undefined && (!Number.isInteger(tf.kopien) || tf.kopien < 1) ? 'Ganzzahl ≥ 1' : undefined}
          onChange={(kopien) => set({ kopien })}
        />
        {tf.kopien !== undefined && tf.kopien > 1 && len('kopienAbstand', 'Versatz der Kopien in x')}
        {len('x0', 'Lage erstes Objekt x₀', { allowNegative: true, hint: 'oben links, zum Nullpunkt der Probe' })}
        {len('y0', 'Lage erstes Objekt y₀', { allowNegative: true, hint: 'Zeilen laufen nach unten (−y)' })}
      </div>
      <TextField label="Notiz zum Teilfeld" value={tf.notiz} placeholder="z. B. Referenz bei N = 1" onChange={(v) => set({ notiz: v })} />
      <p className="raster-summary">{teilfeldText(tf, index)}</p>
    </fieldset>
  );
}

// ---------------------------------------------------------------- Plan-Vorschau

interface Spalte {
  kopf: string;
  wert: (z: PlanZeile) => number | undefined;
  text: (x: number) => string;
}

const ANZEIGE_MAX = 200;

/** Spalten der Vorschau; nur Spalten mit mindestens einem Wert werden gezeigt. */
function spalten(einheit: string | undefined, mitFokus: boolean): Spalte[] {
  return [
    { kopf: 'x [mm]', wert: (z) => z.x, text: (x) => formatNumber(x * 1e3) },
    { kopf: 'y [mm]', wert: (z) => z.y, text: (x) => formatNumber(x * 1e3) },
    { kopf: 'E_p (Quelle)', wert: (z) => z.d.ePulsQuelle, text: (x) => formatSI(x, 'J', 3) },
    { kopf: 'P_avg', wert: (z) => z.d.pAvgQuelle, text: (x) => formatSI(x, 'W', 3) },
    { kopf: mitFokus ? 'F₀(z)' : 'F₀', wert: (z) => (mitFokus ? z.d.F0z : z.d.F0), text: (x) => formatIn(x, 'fluence', 'J/cm²', 3) },
    { kopf: 'z', wert: (z) => (mitFokus ? z.params.fokuslage : undefined), text: (x) => formatSI(x, 'm', 3) },
    { kopf: 'N', wert: (z) => z.params.nPulse, text: (x) => formatNumber(x) },
    { kopf: 'N_ü', wert: (z) => z.params.ueberfahrten, text: (x) => formatNumber(x) },
    { kopf: 'v', wert: (z) => z.params.v, text: (x) => formatIn(x, 'velocity', 'mm/s', 4) },
    { kopf: 'Δx', wert: (z) => z.params.pulsabstand ?? z.d.dx, text: (x) => formatSI(x, 'm', 3) },
    { kopf: 'h', wert: (z) => z.params.hatch, text: (x) => formatSI(x, 'm', 3) },
    { kopf: 'OL', wert: (z) => z.d.OL, text: (x) => `${formatNumber(x * 100, 3)} %` },
    { kopf: 'N₂D', wert: (z) => z.d.N2D, text: (x) => formatNumber(x, 4) },
    { kopf: 't netto', wert: (z) => z.t, text: (x) => formatSI(x, 's', 3) },
    { kopf: `Soll${einheit ? ` [${einheit}]` : ''}`, wert: (z) => z.soll, text: (x) => formatNumber(x, 4) },
  ];
}

/** Parameterplan aller Teilfelder: Zusammenfassung, Tabelle (gekürzt), CSV und Laborblatt. */
export function PlanVorschau(p: {
  params: ExperimentParams;
  versuchsId: string;
  experimentId: string;
  kurve?: Leistungskurve;
  fEff?: number;
}) {
  const navigate = useNavigate();
  const [alle, setAlle] = useState(false);
  const [info, setInfo] = useState<string>();
  const { kurve } = p;
  const plan = useMemo(() => versuchsPlan(p.params, { soll: kurve ? (e) => sollwert(kurve, e) : undefined }), [p.params, kurve]);
  const { zeilen, abgeschnitten } = plan;
  if (!zeilen.length) return null;
  const zeit = planZeit(zeilen);
  const mitFokus = zeilen.some((z) => z.params.fokuslage);
  const cols = spalten(kurve?.einheit, mitFokus).filter((c) => zeilen.some((z) => c.wert(z) !== undefined));
  const shown = alle ? zeilen.slice(0, 2000) : zeilen.slice(0, ANZEIGE_MAX);
  const sollFehlt = kurve && zeilen.some((z) => z.d.ePulsQuelle !== undefined && z.soll === undefined);

  const csv = async () => {
    const r = await shareOrDownload(buildPlanCsv(p.versuchsId, zeilen, kurve?.einheit), planDateiname(p.versuchsId), 'text/csv');
    setInfo(r === 'abgebrochen' ? undefined : `Parameterplan ${r}.`);
  };

  return (
    <div className="plan">
      <h3 className="group-title">Parameterplan</h3>
      <p className="small">
        <strong>{formatNumber(zeilen.length)} Objekte</strong>
        {zeit.t > 0 && (
          <>
            {' '}
            · Netto-Bearbeitungszeit ≈ {formatSI(zeit.t, 's', 3)}
            {zeit.ohneZeit > 0 && ` (${zeit.ohneZeit} Objekte ohne Zeit)`}
          </>
        )}
        <span className="muted"> · ohne Sprung-, Beschleunigungs- und Wartezeiten</span>
      </p>
      {kurve ? (
        <p className="muted small">
          Sollwert aus der Leistungskurve von {kurve.versuch.versuchsId}
          {kurve.fKurve !== undefined ? ` (f_K = ${formatSI(kurve.fKurve, 'Hz')})` : ''}.
          {p.fEff !== undefined && frequenzWeichtAb(kurve, p.fEff) && ' Achtung: Der Versuch läuft mit einer anderen f_eff als die Kurve.'}
          {sollFehlt && ' Leere Sollwerte liegen außerhalb der Kurve (keine Extrapolation).'}
        </p>
      ) : (
        <p className="muted small">Sollwerte erscheinen, wenn unter „Bezug“ ein Versuch mit Leistungskurve steht (z. B. K-PWR-001).</p>
      )}
      {abgeschnitten && <p className="notice notice-warn small">Mehr als 5000 Objekte – der Plan ist gekürzt. Bitte Anzahl oder Kopien prüfen.</p>}
      <div className="table-wrap">
        <table className="report plan-table">
          <thead>
            <tr>
              <th>Objekt</th>
              {cols.map((c) => (
                <th key={c.kopf}>{c.kopf}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((z) => (
              <tr key={z.objekt + z.teilfeldId}>
                <th>{z.objekt}</th>
                {cols.map((c) => {
                  const x = c.wert(z);
                  return <td key={c.kopf}>{x === undefined ? '–' : c.text(x)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {zeilen.length > shown.length && (
        <button type="button" className="link-btn small" onClick={() => setAlle(true)}>
          Alle {formatNumber(Math.min(zeilen.length, 2000))} Zeilen zeigen{zeilen.length > 2000 ? ' (Rest in der CSV)' : ''}
        </button>
      )}
      <div className="row wrap mt">
        <button type="button" className="btn btn-small" onClick={() => void csv()}>
          Parameterplan als CSV
        </button>
        <button type="button" className="btn btn-small" onClick={() => navigate(`/druck/plan/${p.experimentId}`)}>
          Laborblatt drucken
        </button>
        {info && <span className="muted small">{info}</span>}
      </div>
    </div>
  );
}

/**
 * Teilfelder eines Versuchs (ersetzt das eine Raster): je Teilfeld Objekt, feste Werte, Achsen x/y, Kopien und Lage; darunter
 * der Parameterplan. Leere Angaben werden nicht gespeichert.
 */
export function TeilfelderField(p: { value: Teilfeld[] | undefined; onChange: (list: Teilfeld[] | undefined) => void }) {
  const list = p.value ?? [];
  const emit = (next: Teilfeld[]) => p.onChange(next.length ? next : undefined);
  const update = (i: number, tf: Teilfeld) => emit(list.map((x, j) => (j === i ? tf : x)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j]!, next[i]!];
    emit(next);
  };
  const add = (vorlage?: Teilfeld) => {
    const id = neueTeilfeldId(list);
    const name = naechsterName(list);
    emit([...list, vorlage ? { ...structuredClone(vorlage), id, name } : { id, name }]);
  };
  return (
    <>
      <p className="muted small">
        Ein Versuch kann mehrere Teilfelder haben, z. B. A (N = 1, E_p 4 … 40 µJ × 5 Wdh.) und D1 (Quadrate 0,4 mm, E_p × Δx = h). Die
        Parameter oben sind die Grundeinstellung; feste Werte und Achsen eines Teilfelds überschreiben sie. Ein Pulsabstand auf
        einer Achse bestimmt v = Δx · f_eff.
      </p>
      {list.map((tf, i) => (
        <TeilfeldEditor
          key={tf.id}
          tf={tf}
          index={i}
          count={list.length}
          onChange={(x) => update(i, x)}
          onMove={(dir) => move(i, dir)}
          onCopy={() => add(tf)}
          onRemove={() => {
            if (window.confirm(`Teilfeld ${teilfeldName(tf, i)} entfernen?`)) emit(list.filter((_, j) => j !== i));
          }}
        />
      ))}
      <button type="button" className="btn btn-small" onClick={() => add()}>
        + Teilfeld
      </button>
    </>
  );
}
