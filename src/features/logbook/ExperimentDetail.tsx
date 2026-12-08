import { useId, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  componentsRepo,
  experimentsRepo,
  materialsRepo,
  notesRepo,
  samplesRepo,
  seriesRepo,
  systemsRepo,
  versuchsartenRepo,
} from '../../data/repos';
import { MESSORTE, type Experiment, type ExperimentParams, type ExperimentStatus, type Messung, type MessOrt, type W0Quelle } from '../../data/types';
import {
  autoVersuchsId,
  deriveExperiment,
  experimentSnapshot,
  formatDateDe,
  nextProbenFeld,
  normalizeProbenFeld,
  offenePlatzhalter,
  parseTags,
  probenFeldHinweis,
  setW0Keine,
  vorbelegen,
  vorlageEinfuegen,
  w0Vorbelegbar,
} from '../../core/logbook';
import { nextVersuchsId, versuchsIdPrefix } from '../../core/ids';
import { checkLimits } from '../../core/limits';
import { laserLambdas, laserLimits, laserM2, resolvePath, type LaserComponent, type StationComponent } from '../../data/equipment';
import { probeLabel } from '../../data/labels';
import { focusRadius } from '../../core/physics/beam';
import { validatePickerDivider } from '../../core/physics/pulsepicker';
import { FORMULAS } from '../../core/physics/formulas';
import { formatIn, formatNumber, formatSI, type Quantity } from '../../core/physics/units';
import { teilfelderText, schraffurText } from '../../core/teilfelder';
import { frequenzWeichtAb, kurveFuerVersuch, sollwert } from '../../core/leistungskurve';
import { thermalDiffusivity } from '../../core/physics/thermal';
import { NumberInput } from '../../components/NumberInput';
import { ResultTile } from '../../components/ResultTile';
import { Segmented } from '../../components/Segmented';
import { CheckField, SelectField, TextArea, TextField } from '../../components/fields';
import { useAutosave } from '../../components/useAutosave';
import { SaveBadge } from '../../components/SaveBadge';
import { BackLink } from '../../components/MasterDetail';
import { asLaser, asOptik, asScanner } from '../calculator/presets';
import { MESSORT_LABEL, STATUS_LABEL, W0_QUELLE_LABEL, artLabel } from './labels';
import { duplicate } from './actions';
import { useArtAbfrage } from './useArtAbfrage';
import { IdListField } from './IdListField';
import { PlanVorschau, TeilfelderField } from './TeilfelderField';
import { KalibrierungEditor, SchraffurFields, TagesCheckFields } from './TagesCheck';
import { Mentions } from '../notes/Mentions';

type P = ExperimentParams;
const pct = (x: number | undefined) => (x === undefined ? '–' : `${formatNumber(x * 100, 4)} %`);
const byId = (a: string, b: string) => a.localeCompare(b, 'de', { numeric: true });

/** Vorschläge für die Sollgröße einer Leistungsmessung. */
const SOLLGROESSEN = ['Motorspannung', '%-Sollwert', 'Abschwächer-Stellung', 'Diodenstrom'];
/** Einheit des Sollwerts passend zur Sollgröße (Vorschlag für die Leistungskurve). */
const SOLL_EINHEIT: Record<string, string> = { Motorspannung: 'V', '%-Sollwert': '%', Diodenstrom: 'A' };

/** Leere Messung nicht speichern. */
function cleanMessung(m: Messung): Messung | undefined {
  const o = Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined && v !== '')) as Messung;
  return Object.keys(o).length ? o : undefined;
}

function TagInput({ value, onChange }: { value: string[]; onChange: (t: string[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  return (
    <TextField
      label="Tags"
      value={text}
      placeholder="z. B. schwelle, si, linien"
      hint="Mit Komma oder Leerzeichen trennen"
      onChange={(v) => {
        setText(v ?? '');
        onChange(parseTags(v ?? ''));
      }}
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/** Einklappbarer Abschnitt; `open` = Startzustand bzw. Vorschlag, der Nutzer kann umschalten. */
function Collapsible({ title, summary, defaultOpen, children }: { title: string; summary?: ReactNode; defaultOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState<boolean>();
  const isOpen = open ?? defaultOpen;
  const id = useId();
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        <button type="button" className="btn btn-small" aria-expanded={isOpen} aria-controls={id} onClick={() => setOpen(!isOpen)}>
          {isOpen ? 'Einklappen' : 'Aufklappen'}
        </button>
      </div>
      {!isOpen && summary && <p className="muted small">{summary}</p>}
      <div id={id} hidden={!isOpen}>
        {children}
      </div>
    </section>
  );
}

/** Feld auf der Probe: vereinheitlicht die Eingabe (FO2 → F02), prüft das Muster, schlägt das nächste freie Feld vor. */
function ProbenFeldInput(p: { value: string | undefined; onChange: (v: string | undefined) => void; vorschlag?: string; belegtVon?: string }) {
  const id = useId();
  const hinweis = p.belegtVon ? `Feld ${p.value} ist auf dieser Probe schon von ${p.belegtVon} belegt` : probenFeldHinweis(p.value);
  return (
    <div className={`field${hinweis ? ' is-warn' : ''}`}>
      <label htmlFor={id}>Feld auf der Probe</label>
      <input
        id={id}
        value={p.value ?? ''}
        placeholder={p.vorschlag ? `z. B. ${p.vorschlag}` : 'z. B. F03'}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        aria-invalid={hinweis ? true : undefined}
        aria-describedby={`${id}-m`}
        onChange={(e) => p.onChange(normalizeProbenFeld(e.target.value))}
        onBlur={(e) => p.onChange(normalizeProbenFeld(e.target.value, true))}
      />
      <div id={`${id}-m`} className={hinweis ? 'field-warn' : 'field-hint'}>
        {hinweis ?? 'Format F01 … F99'}
        {p.vorschlag && p.value !== p.vorschlag && (
          <>
            {' '}
            <button type="button" className="link-btn" onClick={() => p.onChange(p.vorschlag)}>
              Nächstes freies: {p.vorschlag}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function ExperimentForm({ exp }: { exp: Experiment }) {
  const navigate = useNavigate();
  const [units, setUnits] = useState<Record<string, string>>({});
  const [idInfo, setIdInfo] = useState<string>();

  const series = useLiveQuery(() => seriesRepo.listSorted(), []);
  const systems = useLiveQuery(() => systemsRepo.listSorted(), []);
  const materials = useLiveQuery(() => materialsRepo.listSorted(), []);
  const arten = useLiveQuery(() => versuchsartenRepo.listSorted(), []);
  // alle Versuche inkl. gelöschter in einem Durchgang: Nummernvergabe, Eindeutigkeit, Vorschläge, Probenfelder, Bezüge
  const alleVersuche = useLiveQuery(() => experimentsRepo.all(), []);
  const abfrage = useArtAbfrage();

  const lookup = useMemo(() => {
    const all = alleVersuche ?? [];
    const others = all.filter((e) => e.id !== exp.id);
    const aktiv = others.filter((e) => !e.deleted);
    return {
      /** alle Versuchs-IDs inkl. gelöschter: eine Nummer wird nie neu vergeben */
      allIds: all.map((e) => e.versuchsId),
      /** Versuchs-IDs der anderen (nicht gelöschten) Versuche für die Eindeutigkeitsprüfung */
      taken: new Set(aktiv.map((e) => e.versuchsId)),
      byVersuchsId: new Map(aktiv.map((e) => [e.versuchsId, e])),
      others,
      aktiv,
    };
  }, [alleVersuche, exp.id]);

  const { draft, change, status, error } = useAutosave<Experiment>(
    exp,
    (d) =>
      experimentsRepo.update(d.id, {
        versuchsId: d.versuchsId,
        versuchsartId: d.versuchsartId,
        seriesId: d.seriesId,
        datum: d.datum,
        systemId: d.systemId,
        laserId: d.laserId,
        optikId: d.optikId,
        scannerId: d.scannerId,
        stationId: d.stationId,
        strahlengangId: d.strahlengangId,
        sampleId: d.sampleId,
        probenFeld: d.probenFeld,
        materialId: d.materialId,
        params: d.params,
        bezug: d.bezug?.length ? d.bezug : undefined,
        messung: d.messung,
        kalibrierung: d.kalibrierung,
        tagesCheck: d.tagesCheck,
        abgeleitet: experimentSnapshot(d.params),
        bemerkung: d.bemerkung,
        tags: d.tags,
        status: d.status,
      }),
    (d) =>
      d.versuchsId.trim() === ''
        ? 'Versuchs-ID fehlt'
        : lookup.taken.has(d.versuchsId)
          ? `Versuchs-ID ${d.versuchsId} ist schon vergeben`
          : !/^\d{4}-\d{2}-\d{2}$/.test(d.datum)
            ? 'Datum fehlt'
            : undefined,
  );

  const components = useLiveQuery(
    () => (draft.systemId ? componentsRepo.bySystem(draft.systemId) : Promise.resolve([])),
    [draft.systemId],
  );
  const samples = useLiveQuery(
    () => (draft.materialId ? samplesRepo.byMaterial(draft.materialId) : Promise.resolve([])),
    [draft.materialId],
  );
  // Notizen, die auf die aktuelle ID verweisen (Rückfrage, bevor die ID automatisch neu vergeben wird)
  const notizVerweise = useLiveQuery(async () => (await notesRepo.mentioning([draft.versuchsId])).length, [draft.versuchsId]);

  if (!series || !systems || !materials || !arten || !alleVersuche || !components || !samples || notizVerweise === undefined) return null;

  const p = draft.params;
  const setP = (patch: Partial<P>) => change((d) => ({ ...d, params: { ...d.params, ...patch } }));
  const num = (k: keyof P, label: string, quantity: Quantity, symbol?: string, extra: { warn?: string; hint?: string; allowNegative?: boolean; defUnit?: string; placeholder?: string } = {}) => (
    <NumberInput
      label={label}
      symbol={symbol}
      quantity={quantity}
      value={p[k] as number | undefined}
      unit={units[k] ?? extra.defUnit}
      onUnitChange={(u) => setUnits((s) => ({ ...s, [k]: u }))}
      onChange={(v) => setP({ [k]: v } as Partial<P>)}
      warn={extra.warn}
      hint={extra.hint}
      allowNegative={extra.allowNegative}
      placeholder={extra.placeholder}
    />
  );

  const byType = (...t: string[]) => components.filter((c) => t.includes(c.typ)).map((c) => [c.id, c.name] as const);
  const laser = asLaser(components.find((c) => c.id === draft.laserId));
  const optik = asOptik(components.find((c) => c.id === draft.optikId));
  const scanner = asScanner(components.find((c) => c.id === draft.scannerId));
  const seriesCode = (id: string | undefined) => series.find((s) => s.id === id)?.code ?? '';
  const artOf = (id: string | undefined) => arten.find((a) => a.id === id);
  const art = artOf(draft.versuchsartId);
  const brauchtW0 = art?.brauchtW0 !== false;
  const keinW0 = p.w0Quelle === 'keine';
  const lasers = components.filter((c): c is LaserComponent => c.typ === 'laserquelle');
  const station = components.find((c): c is StationComponent => c.typ === 'station' && c.id === draft.stationId);
  const paths = (station?.params.strahlengaenge ?? []).map((sg) => resolvePath(sg, lasers));
  const currentPath = paths.find((r) => r.path.id === draft.strahlengangId);
  const pathLabel = (r: (typeof paths)[number]) =>
    [r.laser?.name ?? 'Laser ?', r.lambda !== undefined ? formatIn(r.lambda, 'wavelength', 'nm') : (r.band ?? 'λ ?'), r.path.w0 !== undefined ? `w₀ ${formatSI(r.path.w0, 'm')}` : undefined]
      .filter(Boolean)
      .join(' · ');

  // Wärmewerte brauchen κ = λ_th / (ρ c_p) des Werkstoffs
  const material = materials.find((m) => m.id === draft.materialId);
  const kappa = thermalDiffusivity(material?.waermeleitfaehigkeit, material?.dichte, material?.waermekapazitaet);
  const d = deriveExperiment(p, kappa);
  const pp = d.ppTeiler !== undefined;
  // Leistungskurve aus dem Bezug (z. B. K-PWR-001) → Sollwert für E_p
  const kurve = kurveFuerVersuch(draft, alleVersuche);
  const sollEp = sollwert(kurve, d.ePulsQuelle);
  const sollHinweis =
    kurve && d.ePulsQuelle !== undefined
      ? sollEp !== undefined
        ? `Sollwert ${formatNumber(sollEp, 4)}${kurve.einheit ? ` ${kurve.einheit}` : ''} laut ${kurve.versuch.versuchsId}${d.fEff !== undefined && frequenzWeichtAb(kurve, d.fEff) ? ' (Kurve bei anderer f_eff)' : ''}`
        : `außerhalb der Kurve von ${kurve.versuch.versuchsId}`
      : undefined;
  // offene Platzhalter aus der Vorlage (z. B. <Motorspannung>)
  const offen = offenePlatzhalter(draft.bemerkung);
  // Grenzwerte gelten an der Quelle; mit Pulspicker wird P_max mit der Leistung bei Grundfrequenz (E_p · f_rep) verglichen
  const lim = checkLimits({ lambda: p.lambda, tau: p.tau, pAvg: d.pAvgGrund ?? d.pAvgQuelle, ePuls: d.ePulsQuelle, fRep: p.fRep, v: p.v }, laserLimits(laser, p.lambda), scanner);
  const pWarn = lim.pAvg && pp ? 'E_p · f_rep über P_max der Laserquelle' : lim.pAvg;

  // ---------------------------------------------------------------- Versuchs-ID
  const prefix = art ? versuchsIdPrefix(seriesCode(draft.seriesId), art.kuerzel) : undefined;
  const idMismatch = seriesCode(draft.seriesId) !== '' && prefix !== undefined && !draft.versuchsId.startsWith(prefix);
  // Nach dem ersten Export/Import ist die ID fest (sie kann schon in Dateinamen und anderen Geräten stehen)
  const idFixiert = exp.idFixiert === true;
  // Verweise auf die aktuelle ID (Notizen, Bezug/Beleg anderer Versuche)
  const bezogenVon = lookup.aktiv.filter((e) => e.bezug?.includes(draft.versuchsId) || e.params.w0Beleg === draft.versuchsId);
  const verweise = notizVerweise + bezogenVon.length;

  const reassignId = () => {
    if (!art || idFixiert) return;
    const neu = nextVersuchsId([...lookup.allIds, ...lookup.taken, draft.versuchsId], seriesCode(draft.seriesId), art.kuerzel);
    if (!window.confirm(`Versuchs-ID ${draft.versuchsId} durch ${neu} ersetzen?`)) return;
    change((x) => ({ ...x, versuchsId: neu }));
    setIdInfo(`ID geändert: ${draft.versuchsId} → ${neu}`);
  };

  /** Reihe bzw. Art wechseln; die ID folgt, solange sie nicht fixiert ist (bei Verweisen mit Rückfrage). */
  const changeReiheArt = (patch: Pick<Partial<Experiment>, 'seriesId' | 'versuchsartId'>) => {
    const next = { ...draft, ...patch };
    let neu = autoVersuchsId(
      { versuchsId: draft.versuchsId, idFixiert },
      { seriesCode: seriesCode(draft.seriesId), artKuerzel: artOf(draft.versuchsartId)?.kuerzel },
      { seriesCode: seriesCode(next.seriesId), artKuerzel: artOf(next.versuchsartId)?.kuerzel },
      lookup.allIds,
    );
    if (neu && verweise > 0 && !window.confirm(`${draft.versuchsId} wird an ${verweise} Stelle(n) erwähnt (Notizen, Bezug). ID trotzdem in ${neu} ändern?`))
      neu = undefined;
    change((x) => ({ ...x, ...patch, ...(neu ? { versuchsId: neu } : {}) }));
    setIdInfo(neu ? `ID angepasst: ${draft.versuchsId} → ${neu} (noch nicht exportiert)` : undefined);
  };

  // ---------------------------------------------------------------- Probe und Feld
  const felderDerProbe = draft.sampleId ? lookup.others.filter((e) => e.sampleId === draft.sampleId) : [];
  const feldVorschlag = draft.sampleId ? nextProbenFeld(felderDerProbe.map((e) => e.probenFeld)) : undefined;
  const feldBelegtVon = draft.probenFeld
    ? felderDerProbe.find((e) => !e.deleted && e.probenFeld === draft.probenFeld)?.versuchsId
    : undefined;

  // ---------------------------------------------------------------- Station, Laser, w₀
  const onStation = (id: string | undefined) => change((x) => ({ ...x, stationId: id, strahlengangId: undefined }));
  // Strahlengang wählen: Laser übernehmen, λ/τ/M² und (falls die Art w₀ braucht) w₀ nur vorbelegen, wenn leer
  const onStrahlengang = (id: string | undefined) => {
    const r = paths.find((x) => x.path.id === id);
    change((x) => {
      const lambda = x.params.lambda ?? r?.lambda;
      return {
        ...x,
        strahlengangId: id,
        laserId: r?.laser?.id ?? x.laserId,
        params: vorbelegen(
          x.params,
          { lambda: r?.lambda, tau: r?.laser?.params.tauMin, m2: r?.laser ? laserM2(r.laser.params, lambda) : undefined, w0: r?.path.w0 },
          brauchtW0,
        ),
      };
    });
  };
  const onLaser = (id: string | undefined) => {
    const l = asLaser(components.find((c) => c.id === id));
    change((x) => ({
      ...x,
      laserId: id,
      params: {
        ...x.params,
        lambda: x.params.lambda ?? laserLambdas(l)[0],
        tau: x.params.tau ?? l?.tauMin,
        m2: x.params.m2 ?? laserM2(l, x.params.lambda ?? laserLambdas(l)[0]),
      },
    }));
  };

  // Kopplung E_p ↔ P_avg über f_eff: Hinweis auf den jeweils anderen Wert, Warnung bei Widerspruch
  const both = p.ePuls !== undefined && p.pAvg !== undefined && d.fEff !== undefined;
  const mismatch = both && Math.abs(p.ePuls! * d.fEff! - p.pAvg!) > 0.02 * p.pAvg!;
  const fLabel = pp ? 'f_eff' : 'f_rep';

  // w₀ aus Optik + Rohstrahl berechnen
  const w0Calc = focusRadius(p.m2 ?? laser?.m2 ?? 1, p.lambda, optik?.brennweite, laser?.rohstrahlRadius);
  // ohne w₀ (Art braucht keins bzw. bewusst leer) keine Fluenz-/Kaustik-Kacheln
  const ohneStrahl = d.w0 === undefined && (keinW0 || !brauchtW0);

  const setMessung = (patch: Partial<Messung>) => change((x) => ({ ...x, messung: cleanMessung({ ...x.messung, ...patch }) }));
  const zeigeMessung = art?.leistungsmessung === true || draft.messung !== undefined;

  // Vorschläge für Bezug und w₀-Beleg: Kalibrier- und Spotmessungen zuerst
  const artKuerzel = (e: Experiment) => artOf(e.versuchsartId)?.kuerzel;
  const spotIds = lookup.aktiv.filter((e) => artKuerzel(e) === 'SPOT').map((e) => e.versuchsId).sort(byId);
  const bezugOptions = [
    ...lookup.aktiv.filter((e) => ['PWR', 'SPOT'].includes(artKuerzel(e) ?? '')).map((e) => e.versuchsId).sort(byId),
    ...lookup.aktiv.filter((e) => !['PWR', 'SPOT'].includes(artKuerzel(e) ?? '')).map((e) => e.versuchsId).sort(byId),
  ].filter((v) => !draft.bezug?.includes(v));

  const remove = async () => {
    if (!window.confirm(`Versuch ${draft.versuchsId} löschen? Die Nummer wird nicht neu vergeben.`)) return;
    await experimentsRepo.remove(exp.id);
    navigate(`/logbuch/r/${draft.seriesId}`);
  };

  const w0Quellen = (Object.keys(W0_QUELLE_LABEL) as W0Quelle[]).filter((k) => k !== 'keine');

  const strahlInhalt = (
    <>
      <CheckField
        label="w₀ nicht angeben (z. B. Leistungsmessung)"
        checked={keinW0}
        onChange={(an) => change((x) => ({ ...x, params: setW0Keine(x.params, an, currentPath?.path.w0, brauchtW0) }))}
      />
      {keinW0 ? (
        <p className="muted small">
          w₀ bewusst leer: keine Vorbelegung aus Strahlengang/Optik, keine Fluenz-, Intensitäts- und Kaustikwerte. Im Export
          steht Quelle „keine“.
        </p>
      ) : (
        <>
          <div className="two-col">
            {num('w0', 'Fokusradius (1/e²)', 'length', 'w₀')}
            <SelectField<W0Quelle>
              label="Quelle w₀"
              empty="–"
              value={p.w0Quelle}
              options={w0Quellen.map((k) => [k, W0_QUELLE_LABEL[k]] as const)}
              onChange={(v) => setP({ w0Quelle: v })}
            />
          </div>
          <div className="field">
            <label htmlFor="exp-w0beleg">Beleg w₀</label>
            <input
              id="exp-w0beleg"
              list="exp-w0beleg-list"
              value={p.w0Beleg ?? ''}
              placeholder={p.w0Quelle === 'uebernommen' ? 'z. B. vom Kollegen übernommen, Messung vom 20.11.' : 'Versuchs-ID der Spotmessung, z. B. K-SPOT-001, oder Freitext'}
              onChange={(e) => setP({ w0Beleg: e.target.value.trim() === '' ? undefined : e.target.value })}
            />
            <datalist id="exp-w0beleg-list">
              {spotIds.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
            {p.w0Quelle === 'gemessen' && !p.w0Beleg && <div className="field-hint">Bei „gemessen“ die Spotmessung angeben.</div>}
            {p.w0Quelle === 'uebernommen' && !p.w0Beleg && <div className="field-hint">Bei „übernommen“ angeben, von wem bzw. aus welchem Versuch.</div>}
          </div>
          <div className="row wrap">
            <button
              type="button"
              className="btn btn-small"
              disabled={w0Calc === undefined}
              title={w0Calc === undefined ? 'Braucht λ, Optik mit Brennweite und Laser mit Rohstrahlradius' : undefined}
              onClick={() => setP({ w0: w0Calc, w0Quelle: 'berechnet' })}
            >
              w₀ berechnen{w0Calc !== undefined ? ` (${formatSI(w0Calc, 'm')})` : ''}
            </button>
            <button
              type="button"
              className="btn btn-small"
              disabled={optik?.w0Datenblatt === undefined}
              onClick={() => setP({ w0: optik?.w0Datenblatt, w0Quelle: 'datenblatt' })}
            >
              w₀ laut Datenblatt{optik?.w0Datenblatt !== undefined ? ` (${formatSI(optik.w0Datenblatt, 'm')})` : ''}
            </button>
          </div>
        </>
      )}
      <div className="two-col mt">
        {num('m2', 'Strahlqualität', 'none', 'M²')}
        {num('fokuslage', 'Fokuslage (+ = über Oberfläche)', 'length', 'z', { allowNegative: true })}
      </div>
    </>
  );

  return (
    <>
      <section className="card">
        <div className="card-head">
          <h2 className="exp-title">{draft.versuchsId || 'Versuch'}</h2>
          <SaveBadge status={status} error={error} />
        </div>
        <div className="field">
          <span>Status</span>
          <Segmented<ExperimentStatus>
            label="Status"
            value={draft.status}
            options={(Object.keys(STATUS_LABEL) as ExperimentStatus[]).map((k) => [k, STATUS_LABEL[k]] as const)}
            onChange={(v) => change((x) => ({ ...x, status: v }))}
          />
        </div>
        <div className="two-col">
          <div className={`field${error?.startsWith('Versuchs-ID') ? ' is-warn' : ''}`}>
            <span>Versuchs-ID</span>
            <strong className="exp-id">{draft.versuchsId}</strong>
            <div className={error?.startsWith('Versuchs-ID') ? 'field-warn' : 'field-hint'}>
              {error?.startsWith('Versuchs-ID')
                ? error
                : idFixiert
                  ? 'Fest (exportiert) – ändert sich nie.'
                  : 'Folgt Reihe und Art bis zum ersten Export, danach fest.'}
            </div>
          </div>
          <div className="field">
            <label htmlFor="exp-datum">Datum</label>
            <input
              id="exp-datum"
              type="date"
              value={draft.datum}
              onChange={(e) => change((x) => ({ ...x, datum: e.target.value }))}
            />
          </div>
        </div>
        {draft.status === 'durchgefuehrt' && offen.length > 0 && (
          <p className="notice notice-warn small">
            Offene Platzhalter in der Bemerkung: {offen.join(', ')}
          </p>
        )}
        {idInfo && <p className="notice small">{idInfo}</p>}
        {idMismatch && (
          <p className="field-hint">
            ID passt nicht zu Reihe/Art ({prefix}…) – bleibt bestehen.
            {!idFixiert && (
              <>
                {' '}
                <button type="button" className="link-btn" onClick={reassignId}>
                  ID neu vergeben
                </button>
              </>
            )}
          </p>
        )}
        <div className="two-col">
          <SelectField
            label="Versuchsreihe"
            value={draft.seriesId}
            options={series.map((s) => [s.id, `${s.code} ${s.titel}`.trim()] as const)}
            onChange={(v) => v && changeReiheArt({ seriesId: v })}
          />
          <SelectField
            label="Versuchsart"
            empty="– wählen –"
            value={draft.versuchsartId}
            options={arten.map((a) => [a.id, artLabel(a)] as const)}
            error={draft.versuchsartId ? undefined : 'Versuchsart fehlt (Versuch aus älterer Version) – bitte wählen'}
            onChange={(v) => changeReiheArt({ versuchsartId: v })}
          />
        </div>
        <IdListField
          label="Bezug auf Versuche (z. B. Kalibrierung)"
          value={draft.bezug ?? []}
          options={bezugOptions}
          resolve={(v) => lookup.byVersuchsId.get(v)?.id}
          placeholder="Versuchs-ID, z. B. K-PWR-001"
          hint="Leistungskurve, Spotmessung o. Ä., auf die sich dieser Versuch stützt."
          onChange={(v) => change((x) => ({ ...x, bezug: v.length ? v : undefined }))}
        />
        {bezogenVon.length > 0 && (
          <p className="muted small">
            Verwendet von:{' '}
            {[...bezogenVon]
              .sort((a, b) => byId(a.versuchsId, b.versuchsId))
              .map((e, i) => (
                <span key={e.id}>
                  {i > 0 && ', '}
                  <Link to={`/logbuch/v/${e.id}`}>{e.versuchsId}</Link>
                </span>
              ))}
          </p>
        )}
      </section>

      <Section title="Anlage und Probe">
        <SelectField
          label="Anlage"
          empty="– keine –"
          value={draft.systemId}
          options={systems.map((s) => [s.id, s.name] as const)}
          onChange={(v) =>
            change((x) => ({ ...x, systemId: v, laserId: undefined, optikId: undefined, scannerId: undefined, stationId: undefined, strahlengangId: undefined }))
          }
        />
        {draft.systemId && byType('station').length > 0 && (
          <div className="two-col">
            <SelectField label="Bearbeitungsstation" empty="–" value={draft.stationId} options={byType('station')} onChange={onStation} />
            <SelectField
              label="Strahlengang"
              empty={station ? (paths.length ? '–' : '– keine Strahlengänge –') : '– erst Station wählen –'}
              value={draft.strahlengangId}
              options={paths.map((r) => [r.path.id, pathLabel(r)] as const)}
              hint={
                draft.strahlengangId
                  ? w0Vorbelegbar(p, brauchtW0)
                    ? 'Laser, λ und w₀ werden vorbelegt, wenn leer.'
                    : 'Laser und λ werden vorbelegt, wenn leer (w₀ nicht).'
                  : undefined
              }
              onChange={onStrahlengang}
            />
          </div>
        )}
        {draft.systemId && (
          <div className="two-col">
            <SelectField label="Laserquelle" empty="–" value={draft.laserId} options={byType('laserquelle')} onChange={onLaser} />
            <SelectField label="Optik" empty="–" value={draft.optikId} options={byType('optik')} onChange={(v) => change((x) => ({ ...x, optikId: v }))} />
            <SelectField label="Scanner" empty="–" value={draft.scannerId} options={byType('scanner')} onChange={(v) => change((x) => ({ ...x, scannerId: v }))} />
          </div>
        )}
        <div className="two-col">
          <SelectField
            label="Werkstoff"
            empty="– keiner –"
            value={draft.materialId}
            options={materials.map((m) => [m.id, m.kurz ? `${m.name} (${m.kurz})` : m.name] as const)}
            onChange={(v) => change((x) => ({ ...x, materialId: v, sampleId: undefined }))}
          />
          <SelectField
            label="Probe"
            empty={draft.materialId ? (samples.length ? '– keine –' : '– keine Proben angelegt –') : '– erst Werkstoff wählen –'}
            value={draft.sampleId}
            options={samples.map((s) => [s.id, probeLabel(s)] as const)}
            onChange={(v) => change((x) => ({ ...x, sampleId: v }))}
          />
          <ProbenFeldInput
            value={draft.probenFeld}
            vorschlag={feldVorschlag}
            belegtVon={feldBelegtVon}
            onChange={(v) => change((x) => ({ ...x, probenFeld: v }))}
          />
        </div>
      </Section>

      {zeigeMessung && (
        <Section title="Leistungsmessung">
          <div className="two-col">
            {byType('leistungsmesser', 'messgeraet').length > 0 && (
              <SelectField
                label="Messgerät (Anlage)"
                empty="–"
                value={draft.messung?.geraetId}
                options={byType('leistungsmesser', 'messgeraet')}
                onChange={(v) => setMessung({ geraetId: v })}
              />
            )}
            <TextField
              label={byType('leistungsmesser', 'messgeraet').length > 0 ? 'Messgerät (Freitext)' : 'Messgerät'}
              value={draft.messung?.geraet}
              placeholder="Typ, Seriennummer"
              onChange={(v) => setMessung({ geraet: v })}
            />
            <SelectField<MessOrt>
              label="Messort"
              empty="–"
              value={draft.messung?.ort}
              options={MESSORTE.map((k) => [k, MESSORT_LABEL[k]] as const)}
              onChange={(v) => setMessung({ ort: v })}
            />
            <div className="field">
              <label htmlFor="exp-soll">Sollgröße</label>
              <input
                id="exp-soll"
                list="exp-soll-list"
                value={draft.messung?.sollgroesse ?? ''}
                placeholder="z. B. Motorspannung, %-Sollwert"
                onChange={(e) => setMessung({ sollgroesse: e.target.value === '' ? undefined : e.target.value })}
              />
              <datalist id="exp-soll-list">
                {SOLLGROESSEN.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </div>
            <TextField
              label="Sollwerte"
              value={draft.messung?.sollwerte}
              placeholder="z. B. 0–5 V in 0,5-V-Schritten"
              onChange={(v) => setMessung({ sollwerte: v })}
            />
            <TextField
              label="Datei der Kurve"
              value={draft.messung?.datei}
              placeholder={`z. B. ${draft.versuchsId}_leistungskurve.csv`}
              onChange={(v) => setMessung({ datei: v })}
            />
          </div>
          <p className="muted small">Aufbau und Verweis auf die Datei; die Messreihe selbst bleibt in der Datei.</p>
          <KalibrierungEditor
            value={draft.kalibrierung}
            fKurve={d.fEff}
            einheitVorschlag={draft.messung?.sollgroesse ? SOLL_EINHEIT[draft.messung.sollgroesse] : undefined}
            onChange={(k) => change((x) => ({ ...x, kalibrierung: k }))}
          />
        </Section>
      )}

      <Collapsible
        title="Tages-Check"
        defaultOpen={draft.tagesCheck !== undefined}
        summary={
          [
            draft.tagesCheck?.fokusZ0 !== undefined ? `z₀ ${formatIn(draft.tagesCheck.fokusZ0, 'length', 'mm')}` : undefined,
            draft.tagesCheck?.marken,
            draft.tagesCheck?.kontrolle?.length ? `${draft.tagesCheck.kontrolle.length} Kontrollmessung(en)` : undefined,
          ]
            .filter(Boolean)
            .join(' · ') || 'Fokus z₀, Marken und Leistungskontrolle des Versuchstags.'
        }
      >
        <TagesCheckFields
          value={draft.tagesCheck}
          kurve={kurve}
          ePulsVorschlag={d.ePulsQuelle}
          onChange={(t) => change((x) => ({ ...x, tagesCheck: t }))}
        />
      </Collapsible>

      <Section title="Laser">
        {laser && laserLambdas(laser).length > 1 && (
          <div className="chips" role="radiogroup" aria-label="Wellenlänge der Laserquelle">
            {laserLambdas(laser).map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={p.lambda === l}
                className={`chip chip-btn${p.lambda === l ? ' active' : ''}`}
                onClick={() => setP({ lambda: l })}
              >
                {formatIn(l, 'wavelength', 'nm')}
              </button>
            ))}
          </div>
        )}
        <div className="two-col">
          {num('lambda', 'Wellenlänge', 'wavelength', 'λ', { warn: lim.lambda })}
          {num('tau', 'Pulsdauer (FWHM)', 'time', 'τ', { warn: lim.tau })}
          {num('pAvg', pp ? 'Mittlere Leistung (nach Pulspicker)' : 'Mittlere Leistung', 'power', 'P_avg', {
            warn: pWarn ?? (mismatch ? `Passt nicht zu E_p · ${fLabel}` : undefined),
            hint:
              p.pAvg === undefined && d.pAvgQuelle !== undefined
                ? `= ${formatSI(d.pAvgQuelle, 'W')} aus E_p · ${fLabel}`
                : pp && d.pAvgGrund !== undefined
                  ? `Quelle bei f_rep: ${formatSI(d.pAvgGrund, 'W')}`
                  : undefined,
          })}
          {num('ePuls', 'Pulsenergie', 'energy', 'E_p', {
            warn: lim.ePuls,
            hint:
              [p.ePuls === undefined && d.ePulsQuelle !== undefined ? `= ${formatSI(d.ePulsQuelle, 'J')} aus P_avg / ${fLabel}` : undefined, sollHinweis]
                .filter(Boolean)
                .join(' · ') || undefined,
          })}
          {num('fRep', pp ? 'Repetitionsrate (Grundfrequenz)' : 'Repetitionsrate', 'frequency', 'f_rep', { warn: lim.fRep })}
          {num('ppTeiler', 'Pulspicker-Teiler', 'none', 'N_PP', {
            placeholder: '1',
            warn: validatePickerDivider(p.ppTeiler),
            hint: pp && d.fEff !== undefined ? `f_eff = f_rep / ${d.ppTeiler} = ${formatSI(d.fEff, 'Hz')}` : 'leer = ohne Pulspicker',
          })}
          {num('transmission', 'Abschwächung (Transmission)', 'fraction', 'T', { hint: 'leer = 100 %' })}
        </div>
        <h3 className="group-title">Burst</h3>
        <div className="two-col">
          <NumberInput
            label="Pulse pro Burst"
            quantity="none"
            value={p.burst?.anzahl}
            onChange={(v) => setP({ burst: { ...p.burst, anzahl: v } })}
          />
          <NumberInput
            label="Intra-Burst-Frequenz"
            quantity="frequency"
            unit={units.burstFreq ?? 'MHz'}
            onUnitChange={(u) => setUnits((s) => ({ ...s, burstFreq: u }))}
            value={p.burst?.freq}
            onChange={(v) => setP({ burst: { ...p.burst, freq: v } })}
          />
        </div>
        <TextField label="Burst-Info" value={p.burst?.info} onChange={(v) => setP({ burst: { ...p.burst, info: v } })} />
        <p className="muted small">
          Ab 2 Pulsen pro Burst gelten Leistung und Pulsenergie pro Burst; abgeleitete Werte pro Sub-Puls. Mit Pulspicker gelten
          Grenzwerte für f_rep, Leistung, Pulsabstand und Pulse pro Ort für f_eff.
        </p>
      </Section>

      {brauchtW0 ? (
        <Section title="Strahl">{strahlInhalt}</Section>
      ) : (
        <Collapsible
          title="Strahl"
          defaultOpen={p.w0 !== undefined}
          summary={`Für ${art?.kuerzel ?? 'diese Art'} wird kein w₀ gebraucht – keine Vorbelegung, keine Fluenzwerte.`}
        >
          {strahlInhalt}
        </Collapsible>
      )}

      <Section title="Scan">
        <div className="two-col">
          {num('v', 'Scangeschwindigkeit', 'velocity', 'v', { warn: lim.v })}
          {num('pulsabstand', 'Pulsabstand', 'length', 'Δx', {
            hint: p.pulsabstand === undefined && d.dx !== undefined ? `= ${formatSI(d.dx, 'm')} aus v / ${fLabel}` : undefined,
          })}
          {num('hatch', 'Hatch', 'length', 'h')}
          {num('nPulse', 'Pulse pro Ort', 'none', 'N')}
          {num('ueberfahrten', 'Überfahrten', 'none')}
        </div>
        <TextField label="Scanstrategie" value={p.strategie} placeholder="z. B. Linien bidirektional, 90° Kreuz" onChange={(v) => setP({ strategie: v })} />
        <SchraffurFields value={p.schraffur} onChange={(schraffur) => setP({ schraffur })} />
        {p.schraffur && <p className="raster-summary">{schraffurText(p.schraffur)}</p>}
        <div className="two-col">
          <TextField label="Atmosphäre" value={p.atmosphaere} placeholder="z. B. Luft, N₂" onChange={(v) => setP({ atmosphaere: v })} />
          <TextField label="Absaugung" value={p.absaugung} onChange={(v) => setP({ absaugung: v })} />
        </div>
      </Section>

      <Collapsible
        title="Teilfelder und Parameterplan"
        defaultOpen={!!p.teilfelder?.length}
        summary={teilfelderText(p.teilfelder) ?? 'Keine Teilfelder beschrieben.'}
      >
        <TeilfelderField value={p.teilfelder} onChange={(teilfelder) => setP({ teilfelder })} />
        <PlanVorschau params={p} versuchsId={draft.versuchsId} experimentId={exp.id} kurve={kurve} fEff={d.fEff} />
      </Collapsible>

      <section className="card">
        <h2>Abgeleitete Werte</h2>
        <div className="tiles">
          <ResultTile label={d.nBurst !== undefined ? 'E_burst am Werkstück' : 'E_p am Werkstück'} value={formatSI(d.ePuls, 'J')} tex={pp ? FORMULAS.ePulsPP : FORMULAS.ePuls} />
          <ResultTile label="P_avg am Werkstück" value={formatSI(d.pAvg, 'W')} tex={FORMULAS.pAvg} />
          {pp && (
            <ResultTile
              label="f_eff (Pulspicker)"
              value={formatSI(d.fEff, 'Hz')}
              tex={FORMULAS.fEff}
              sub={d.fEff ? `Pulsperiode ${formatSI(1 / d.fEff, 's')}` : undefined}
            />
          )}
          {d.nBurst !== undefined && <ResultTile label={`E_sub (n = ${d.nBurst})`} value={formatSI(d.ePulsSub, 'J')} tex={FORMULAS.eSub} />}
          {d.nBurst !== undefined && d.dtSub !== undefined && <ResultTile label="Sub-Puls-Abstand Δt" value={formatSI(d.dtSub, 's')} tex={FORMULAS.dtSub} />}
          {!ohneStrahl && (
            <>
              <ResultTile label={d.nBurst !== undefined ? 'F₀ Burst' : 'Spitzenfluenz F₀'} value={formatIn(d.F0, 'fluence')} tex={FORMULAS.F0} />
              {p.fokuslage ? <ResultTile label="F₀(z) Oberfläche" value={formatIn(d.F0z, 'fluence')} tex={FORMULAS.F0z} /> : null}
              {d.nBurst !== undefined && <ResultTile label="F₀,sub" value={formatIn(d.F0Sub, 'fluence')} tex={FORMULAS.F0Sub} />}
              <ResultTile label={d.nBurst !== undefined ? 'I₀ (Sub-Puls)' : 'Spitzenintensität I₀'} value={formatIn(d.I0, 'intensity')} tex={FORMULAS.I0} />
              <ResultTile label="Rayleighlänge z_R" value={formatSI(d.zR, 'm')} tex={FORMULAS.zR} />
            </>
          )}
          <ResultTile label="Pulsabstand Δx" value={formatSI(d.dx, 'm')} tex={FORMULAS.dx} />
          {d.tVerweil !== undefined && <ResultTile label="Verweilzeit 2w/v" value={formatSI(d.tVerweil, 's')} tex={FORMULAS.tVerweil} />}
          {!ohneStrahl && (
            <>
              <ResultTile label="Pulsüberlapp OL" value={pct(d.OL)} tex={FORMULAS.OL} warn={d.OL !== undefined && d.OL < 0 ? 'Lücke' : undefined} />
              <ResultTile label="N_1D" value={formatNumber(d.N1D)} tex={FORMULAS.N1D} />
              <ResultTile label="N_2D" value={formatNumber(d.N2D)} tex={FORMULAS.N2D} />
              <ResultTile label="Linienüberlapp OL_h" value={pct(d.OLh)} tex={FORMULAS.OLh} />
            </>
          )}
        </div>
        {ohneStrahl && <p className="muted small mt">Ohne w₀ keine Fluenz-, Intensitäts-, Kaustik- und Überlappwerte.</p>}
        {kappa !== undefined ? (
          <>
            <h3 className="group-title">Wärme (Abschätzung)</h3>
            <div className="tiles">
              <ResultTile label="κ Werkstoff" value={formatIn(kappa, 'diffusivity', 'mm²/s')} tex={FORMULAS.kappa} />
              <ResultTile label="Pulsperiode t_P" value={formatSI(d.tPeriode, 's')} tex={FORMULAS.tPeriode} />
              <ResultTile label="l_th zwischen Pulsen" value={formatSI(d.lthPeriode, 'm')} tex={FORMULAS.lthPeriode} />
              <ResultTile
                label="l_th / w(z)"
                value={formatNumber(d.lthVerhaeltnis, 3)}
                tex={FORMULAS.lthVerhaeltnis}
                sub={d.lthVerhaeltnis === undefined ? undefined : d.lthVerhaeltnis < 0.1 ? 'Wärme bleibt im Spot → Akkumulation möglich' : d.lthVerhaeltnis > 1 ? 'Wärme verteilt sich zwischen den Pulsen' : 'Übergangsbereich'}
              />
              <ResultTile label="l_th während τ" value={formatSI(d.lthTau, 'm')} tex={FORMULAS.lthTau} />
            </div>
            <p className="muted small">Modellfreie Größenordnungen (keine Temperatur); Konvention l_th = √(κt).</p>
          </>
        ) : (
          draft.materialId && (
            <p className="muted small mt">Für Wärmewerte beim Werkstoff Wärmeleitfähigkeit, Dichte und Wärmekapazität eintragen.</p>
          )
        )}
        <p className="muted small mt">
          Wird beim Speichern als Snapshot abgelegt (Formelversion {experimentSnapshot(p).formelVersion}
          {exp.abgeleitet && exp.abgeleitet.formelVersion !== experimentSnapshot(p).formelVersion
            ? `, gespeichert mit ${exp.abgeleitet.formelVersion}`
            : ''}
          ).
        </p>
      </section>

      <section className="card">
        <TextArea
          label="Bemerkung"
          rows={4}
          value={draft.bemerkung}
          placeholder="Kurz: was beobachtet, Verweis auf Messdateien …"
          error={offen.length ? `Offene Platzhalter: ${offen.join(', ')}` : undefined}
          onChange={(v) => change((x) => ({ ...x, bemerkung: v }))}
        />
        {art?.vorlage && !draft.bemerkung?.includes(art.vorlage) && (
          <button type="button" className="btn btn-small" onClick={() => change((x) => ({ ...x, bemerkung: vorlageEinfuegen(x.bemerkung, art.vorlage!) }))}>
            Vorlage {art.kuerzel} einfügen
          </button>
        )}
        <TagInput value={draft.tags} onChange={(t) => change((x) => ({ ...x, tags: t }))} />
        <p className="muted small">
          Messergebnisse und Rohdaten bleiben außerhalb der App; die Versuchs-ID {draft.versuchsId} dient als Verweis auf
          die Dateien.
        </p>
      </section>

      <section className="card row wrap">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            void experimentsRepo.get(exp.id).then(async (cur) => {
              if (!cur) return;
              const src = { ...cur, ...draft };
              const run = async (artId?: string) => navigate(`/logbuch/v/${(await duplicate(src, artId)).id}`);
              if (src.versuchsartId) await run();
              else abfrage.ask('Dieser Versuch hat keine Versuchsart – Art für die Kopie', run);
            })
          }
        >
          Duplizieren
        </button>
        <button type="button" className="btn" onClick={() => navigate(`/druck/v/${exp.id}`)}>
          Drucken
        </button>
        <button type="button" className="btn btn-danger" onClick={() => void remove()}>
          Versuch löschen
        </button>
        {abfrage.element && <div className="grow">{abfrage.element}</div>}
        <span className="muted small">
          Angelegt {formatDateDe(exp.createdAt)} · zuletzt geändert {formatDateDe(exp.updatedAt)}
        </span>
      </section>
    </>
  );
}

export function ExperimentDetail() {
  const { experimentId = '' } = useParams();
  const exp = useLiveQuery(() => experimentsRepo.get(experimentId), [experimentId]);
  const series = useLiveQuery(() => (exp ? seriesRepo.get(exp.seriesId) : Promise.resolve(undefined)), [exp?.seriesId]);
  if (exp === undefined) return null;
  if (exp.deleted) return <p className="muted">Dieser Versuch wurde gelöscht.</p>;
  return (
    <div className="stack">
      <BackLink to={`/logbuch/r/${exp.seriesId}`} label={series ? `${series.code} ${series.titel}`.trim() : 'Reihe'} />
      <ExperimentForm key={exp.id} exp={exp} />
      <Mentions refId={exp.versuchsId} />
    </div>
  );
}
