import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { componentsRepo, experimentsRepo, materialsRepo } from '../../data/repos';
import { alleKurven, frequenzWeichtAb, sollwert } from '../../core/leistungskurve';
import { leistungBeiSoll, pulsenergieBeiSoll } from '../../core/physics/kalibrierung';
import { thermalDiffusivity } from '../../core/physics/thermal';
import { formatDateDe } from '../../core/logbook';
import { checkLimits, type LimitField } from '../../core/limits';
import { laserLimits } from '../../data/equipment';
import { PresetPanel } from './PresetPanel';
import { TransferPanel } from './TransferPanel';
import { asLaser, asOptik, asScanner } from './presets';
import { derive } from '../../core/physics/derive';
import { pulseEnergyForFluence, transmissionForTarget } from '../../core/physics/fluence';
import { FORMULAS } from '../../core/physics/formulas';
import { formatIn, formatNumber, formatSI } from '../../core/physics/units';
import { validatePickerDivider } from '../../core/physics/pulsepicker';
import { NumberInput } from '../../components/NumberInput';
import { ResultTile } from '../../components/ResultTile';
import { Segmented } from '../../components/Segmented';
import { useThemeVersion } from '../../components/useThemeVersion';
import { CausticPlot } from './CausticPlot';
import { Link } from 'react-router-dom';
import { CALC_FIELDS, DEFAULT_UNITS, calcDeriveInput, type CalcField, type CalcState } from './state';
import { useCalcState } from './useCalcState';

const pct = (x: number | undefined) => (x === undefined ? '–' : `${formatNumber(x * 100, 4)} %`);

export function CalculatorScreen() {
  const [s, update, reset] = useCalcState();
  const [plotOpen, setPlotOpen] = useState(true);
  const themeVersion = useThemeVersion();

  const set = (k: CalcField) => (x: number | undefined) =>
    update((st) => ({ ...st, v: { ...st.v, [k]: x }, ...(k === 'w0' ? { w0Quelle: undefined } : {}) }));
  const setUnit = (k: CalcField) => (u: string) => update((st) => ({ ...st, u: { ...st.u, [k]: u } }));

  const components = useLiveQuery(
    () => (s.preset.systemId ? componentsRepo.bySystem(s.preset.systemId) : Promise.resolve([])),
    [s.preset.systemId],
  );
  const laser = asLaser(components?.find((c) => c.id === s.preset.laserId));
  const scanner = asScanner(components?.find((c) => c.id === s.preset.scannerId));
  const optik = asOptik(components?.find((c) => c.id === s.preset.optikId));
  const material = useLiveQuery(() => (s.preset.materialId ? materialsRepo.get(s.preset.materialId) : Promise.resolve(undefined)), [s.preset.materialId]);
  const kappaMaterial = thermalDiffusivity(material?.waermeleitfaehigkeit, material?.dichte, material?.waermekapazitaet);
  // Versuche mit Leistungskurve (z. B. K-PWR-001)
  const kurven = useLiveQuery(async () => alleKurven(await experimentsRepo.list()), []);
  const kurve = kurven?.find((k) => k.versuch.id === s.kurveId);

  const field = (k: CalcField, extra: { warn?: string; hint?: string; allowNegative?: boolean; placeholder?: string } = {}) => {
    const def = CALC_FIELDS[k];
    const limitWarn = k in limits ? limits[k as LimitField] : undefined;
    return (
      <NumberInput
        key={k}
        label={def.label}
        symbol={def.symbol}
        quantity={def.quantity}
        value={s.v[k]}
        unit={s.u[k] ?? DEFAULT_UNITS[k]}
        onChange={set(k)}
        onUnitChange={setUnit(k)}
        {...extra}
        warn={extra.warn ?? limitWarn}
      />
    );
  };

  const v = s.v;
  const d = useMemo(() => derive(calcDeriveInput(s)), [s]);
  const burst = d.nBurst !== undefined;

  // Grenzwerte gegen Datenblatt (an der Quelle). Die Energie-Warnung erscheint am gerade sichtbaren Eingabefeld.
  // Mit Pulspicker: P_max gegen die Leistung der Quelle bei Grundfrequenz (E_p · f_rep), f_rep-Grenzen gegen f_rep
  const pp = d.ppTeiler !== undefined;
  const lim = checkLimits(
    { lambda: v.lambda, tau: v.tau, pAvg: d.pAvgGrund ?? d.pAvgQuelle, ePuls: d.ePulsQuelle, fRep: v.fRep, v: v.v },
    laserLimits(laser, v.lambda),
    scanner,
  );
  const energyWarn = [lim.pAvg && pp ? 'E_p · f_rep über P_max der Laserquelle' : lim.pAvg, lim.ePuls].filter(Boolean).join(' · ') || undefined;
  const limits: Partial<Record<LimitField, string>> = { ...lim, pAvg: energyWarn, ePuls: energyWarn };

  // Unterrechner: Abschwächung für Zielfluenz (auf der Oberfläche, also mit w(z))
  const eZiel = pulseEnergyForFluence(v.zielF, d.wz);
  const tZiel = transmissionForTarget(eZiel, d.ePulsQuelle);

  const tWarn = v.transmission !== undefined && (v.transmission < 0 || v.transmission > 1) ? 'T muss zwischen 0 und 100 % liegen' : undefined;
  const belowThreshold = d.F0z !== undefined && d.fthEff !== undefined && d.F0z <= d.fthEff;
  const hasDefocus = v.z !== undefined && v.z !== 0;

  return (
    <div className="calc">
      <div className="calc-toolbar">
        <p className="muted small">
          Gauß-Strahl (TEM00 mit M²), τ = FWHM, Werte live. Gelb = Grenzwert der gewählten Komponente überschritten.
        </p>
        <button type="button" className="btn" onClick={reset}>
          Zurücksetzen
        </button>
      </div>

      <div className="calc-grid">
        <div className="calc-inputs">
          <PresetPanel state={s} update={update} components={components} />
          <section className="card">
            <h2>Puls</h2>
            {field('lambda')}
            {field('tau')}
            <div className="field-switch">
              <Segmented
                label="Eingabe Energie"
                value={s.energyMode}
                options={[
                  ['pAvg', 'Leistung'],
                  ['ePuls', 'Pulsenergie'],
                ]}
                onChange={(m) => update((st): CalcState => ({ ...st, energyMode: m }))}
              />
            </div>
            {s.energyMode === 'pAvg'
              ? field('pAvg', { hint: d.ePulsQuelle !== undefined ? `→ E_p = ${formatSI(d.ePulsQuelle, 'J')}` : undefined })
              : field('ePuls', { hint: d.pAvgQuelle !== undefined ? `→ P_avg = ${formatSI(d.pAvgQuelle, 'W')}` : undefined })}
            {field('fRep', { hint: pp ? 'Grundfrequenz der Quelle (Grenzwerte gelten hierfür)' : undefined })}
            {field('ppTeiler', {
              placeholder: '1',
              warn: validatePickerDivider(v.ppTeiler),
              hint: pp && d.fEff !== undefined ? `f_eff = ${formatSI(d.fEff, 'Hz')} (E_p ↔ P_avg, Δx)` : 'leer = ohne Pulspicker',
            })}
            {burst && (
              <p className="notice small">
                Burst aktiv: n = {d.nBurst}, Energie/Leistung gelten pro Burst. Spitzenleistung, Intensität und Abtrag
                beziehen sich auf den Sub-Puls. <Link to="/rechner/burst">Burst bearbeiten</Link>
              </p>
            )}
            {field('transmission', {
              placeholder: '100',
              warn: tWarn,
              hint: 'Quelle → Werkstück; leer = 100 %',
            })}
            <label className="field">
              <span>Zeitprofil</span>
              <select
                value={s.profile}
                onChange={(e) => update((st) => ({ ...st, profile: e.target.value === 'sech2' ? 'sech2' : 'gauss' }))}
              >
                <option value="gauss">Gauß</option>
                <option value="sech2">sech²</option>
              </select>
            </label>
          </section>

          <section className="card">
            <h2>Strahl</h2>
            <div className="field-switch">
              <Segmented
                label="Fokusradius"
                value={s.w0Mode}
                options={[
                  ['optik', 'aus Optik'],
                  ['direkt', 'w₀ direkt'],
                ]}
                onChange={(m) => update((st): CalcState => ({ ...st, w0Mode: m }))}
              />
            </div>
            {field('m2', { placeholder: '1' })}
            {s.w0Mode === 'optik' ? (
              <>
                {field('f')}
                {field('wL')}
              </>
            ) : (
              field('w0')
            )}
            {field('z', { allowNegative: true, placeholder: '0' })}
          </section>

          <section className="card">
            <h2>Scan</h2>
            {field('v')}
            {field('hatch')}
            {field('area')}
            {field('nLayer')}
          </section>

          <section className="card">
            <h2>Material</h2>
            {field('fth')}
            {field('delta')}
            {field('s', { hint: 'Optional, für F_th(N) mit Inkubation' })}
            {field('nPulse')}
            {field('kappa', {
              hint:
                kappaMaterial !== undefined
                  ? `Werkstoff: ${formatIn(kappaMaterial, 'diffusivity', 'mm²/s')} aus λ_th / (ρ c_p)`
                  : 'Optional, für Wärmewerte (l_th zwischen Pulsen)',
            })}
            {kappaMaterial !== undefined && v.kappa !== kappaMaterial && (
              <button type="button" className="btn btn-small" onClick={() => set('kappa')(kappaMaterial)}>
                κ vom Werkstoff übernehmen
              </button>
            )}
          </section>
        </div>

        <div className="calc-results">
          <section>
            <h2>Puls &amp; Leistung</h2>
            <div className="tiles">
              <ResultTile
                label={burst ? 'E_burst am Werkstück' : 'E_p am Werkstück'}
                value={formatSI(d.ePuls, 'J')}
                sub={burst ? `E_sub = ${formatSI(d.ePulsSub, 'J')}` : undefined}
                tex={`\\begin{gathered}${FORMULAS.ePuls}\\\\ ${FORMULAS.transmission}\\end{gathered}`}
              />
              <ResultTile
                label="P_avg am Werkstück"
                value={formatSI(d.pAvg, 'W')}
                tex={FORMULAS.pAvg}
                sub={pp && d.pAvgGrund !== undefined ? `Quelle bei f_rep: ${formatSI(d.pAvgGrund, 'W')}` : undefined}
              />
              {pp && (
                <ResultTile
                  label="f_eff (Pulspicker)"
                  value={formatSI(d.fEff, 'Hz')}
                  tex={FORMULAS.fEff}
                  sub={d.fEff ? `Pulsperiode ${formatSI(1 / d.fEff, 's')}` : undefined}
                />
              )}
              <ResultTile label={burst ? 'P_pk (Sub-Puls)' : 'Spitzenleistung P_pk'} value={formatSI(d.pPk, 'W')} tex={FORMULAS.pPk} />
              <ResultTile label={burst ? 'I₀ (Sub-Puls)' : 'Spitzenintensität I₀'} value={formatIn(d.I0, 'intensity')} tex={FORMULAS.I0} />
            </div>
          </section>

          <section>
            <h2>Strahl &amp; Fluenz</h2>
            <div className="tiles">
              <ResultTile
                label={d.w0Berechnet ? 'Fokusradius w₀ (berechnet)' : s.w0Quelle === 'd2' ? 'Fokusradius w₀ (D²-Fit)' : 'Fokusradius w₀'}
                value={formatSI(d.w0, 'm')}
                tex={d.w0Berechnet ? FORMULAS.w0 : undefined}
                sub={d.w0 !== undefined ? `Ø ${formatSI(2 * d.w0, 'm')}` : undefined}
              />
              <ResultTile
                label="Rayleighlänge z_R"
                value={formatSI(d.zR, 'm')}
                tex={FORMULAS.zR}
                sub={d.dof !== undefined ? `Schärfentiefe 2z_R = ${formatSI(d.dof, 'm')}` : undefined}
              />
              <ResultTile
                label={burst ? 'F₀ Burst (Fokus)' : 'Spitzenfluenz F₀ (Fokus)'}
                value={formatIn(d.F0, 'fluence')}
                tex={FORMULAS.F0}
                sub={burst ? `Sub-Puls: ${formatIn(d.F0Sub, 'fluence')}` : undefined}
              />
              <ResultTile label="Mittlere Fluenz F̄" value={formatIn(d.Fmean, 'fluence')} tex={FORMULAS.Fmean} />
              {hasDefocus && (
                <>
                  <ResultTile label="Strahlradius w(z) Oberfläche" value={formatSI(d.wz, 'm')} tex={FORMULAS.wz} />
                  <ResultTile label="F₀(z) Oberfläche" value={formatIn(d.F0z, 'fluence')} tex={FORMULAS.F0z} />
                </>
              )}
            </div>
          </section>

          <section>
            <h2>Scan</h2>
            <div className="tiles">
              <ResultTile label="Pulsabstand Δx" value={formatSI(d.dx, 'm')} tex={FORMULAS.dx} />
              <ResultTile
                label="Pulsüberlapp OL"
                value={pct(d.OL)}
                tex={FORMULAS.OL}
                warn={d.OL !== undefined && d.OL < 0 ? 'Lücke zwischen Pulsen' : undefined}
              />
              <ResultTile label="Pulse pro Spot N_1D" value={formatNumber(d.N1D)} tex={FORMULAS.N1D} />
              <ResultTile label="Pulse pro Fläche N_2D" value={formatNumber(d.N2D)} tex={FORMULAS.N2D} />
              <ResultTile
                label="Linienüberlapp OL_h"
                value={pct(d.OLh)}
                tex={FORMULAS.OLh}
                warn={d.OLh !== undefined && d.OLh < 0 ? 'Lücke zwischen Linien' : undefined}
              />
              <ResultTile
                label="Bearbeitungszeit Fläche"
                value={formatIn(d.tFlaeche, 'duration', d.tFlaeche !== undefined && d.tFlaeche >= 120 ? 'min' : 's')}
                tex={FORMULAS.tFlaeche}
                sub="ohne Sprung-/Beschleunigungszeiten"
              />
            </div>
            {hasDefocus && <p className="muted small">Bei Defokus wird w(z) auf der Oberfläche statt w₀ eingesetzt.</p>}
          </section>

          <section>
            <h2>Ablation</h2>
            <div className="tiles">
              {v.s !== undefined && v.nPulse !== undefined && (
                <ResultTile label="Schwelle F_th(N)" value={formatIn(d.fthEff, 'fluence')} tex={FORMULAS.fthEff} />
              )}
              <ResultTile
                label="Kraterdurchmesser D"
                value={formatSI(d.D, 'm')}
                tex={FORMULAS.D}
                warn={
                  burst
                    ? d.F0zSub !== undefined && d.fthEff !== undefined && d.F0zSub <= d.fthEff
                      ? 'F₀,sub ≤ F_th: kein Abtrag'
                      : undefined
                    : belowThreshold
                      ? 'F₀ ≤ F_th: kein Abtrag'
                      : undefined
                }
              />
              <ResultTile label={burst ? 'Tiefe pro Burst' : 'Tiefe pro Puls z_abl'} value={formatSI(d.zAbl, 'm')} tex={burst ? FORMULAS.zAblBurst : FORMULAS.zAbl} />
              <ResultTile label={burst ? 'Volumen pro Burst' : 'Volumen pro Puls V_p'} value={formatIn(d.Vp, 'volume')} tex={burst ? FORMULAS.VBurst : FORMULAS.Vp} />
              <ResultTile label="Spez. Abtragsrate V̇/P" value={formatIn(d.VdotP, 'removalRate')} tex={burst ? FORMULAS.VdotPBurst : FORMULAS.VdotP} />
              <ResultTile label="Optimale Fluenz F₀,opt" value={formatIn(d.F0opt, 'fluence')} tex={FORMULAS.F0opt} />
              <ResultTile label="(V̇/P)_max" value={formatIn(d.VdotPmax, 'removalRate')} tex={FORMULAS.VdotPmax} />
              <ResultTile
                label={burst ? 'E_burst,opt am Werkstück' : 'E_p,opt am Werkstück'}
                value={formatSI(d.EpOpt, 'J')}
                tex={burst ? FORMULAS.EBurstOpt : FORMULAS.EpOpt}
                sub={d.Topt !== undefined ? `→ Abschwächung T = ${pct(d.Topt)}` : undefined}
                warn={d.Topt !== undefined && d.Topt > 1 ? 'Mehr Energie nötig als verfügbar' : undefined}
              />
            </div>
          </section>

          <section className="card">
            <h2>Abschwächung für Zielfluenz</h2>
            {field('zielF')}
            <div className="tiles">
              <ResultTile label="Benötigte E_p am Werkstück" value={formatSI(eZiel, 'J')} tex={FORMULAS.EpZiel} />
              <ResultTile
                label="Abschwächung T"
                value={pct(tZiel)}
                tex={FORMULAS.Topt}
                warn={tZiel !== undefined && tZiel > 1 ? 'Ziel mit der Quelle nicht erreichbar' : undefined}
              />
            </div>
          </section>

          {d.lthPeriode !== undefined && (
            <section>
              <h2>Wärme (Abschätzung)</h2>
              <div className="tiles">
                <ResultTile label="Pulsperiode t_P" value={formatSI(d.tPeriode, 's')} tex={FORMULAS.tPeriode} />
                <ResultTile label="l_th zwischen Pulsen" value={formatSI(d.lthPeriode, 'm')} tex={FORMULAS.lthPeriode} />
                <ResultTile
                  label="l_th / w(z)"
                  value={formatNumber(d.lthVerhaeltnis, 3)}
                  tex={FORMULAS.lthVerhaeltnis}
                  sub={d.lthVerhaeltnis === undefined ? undefined : d.lthVerhaeltnis < 0.1 ? 'Wärme bleibt im Spot → Akkumulation möglich' : d.lthVerhaeltnis > 1 ? 'Wärme verteilt sich zwischen den Pulsen' : 'Übergangsbereich'}
                />
                <ResultTile label="l_th während τ" value={formatSI(d.lthTau, 'm')} tex={FORMULAS.lthTau} />
                <ResultTile label="Verweilzeit 2w/v" value={formatSI(d.tVerweil, 's')} tex={FORMULAS.tVerweil} />
              </div>
              <p className="muted small">Modellfreie Größenordnungen, keine Temperatur. Konvention l_th = √(κt).</p>
            </section>
          )}

          <section className="card">
            <h2>Leistungskurve</h2>
            {kurven && kurven.length > 0 ? (
              <>
                <label className="field">
                  <span>Kurve aus Versuch</span>
                  <select value={s.kurveId ?? ''} onChange={(e) => update((st) => ({ ...st, kurveId: e.target.value || undefined }))}>
                    <option value="">– wählen –</option>
                    {kurven.map((k) => (
                      <option key={k.versuch.id} value={k.versuch.id}>
                        {k.versuch.versuchsId} · {formatDateDe(k.versuch.datum)}
                        {k.gueltig ? ` · ${k.gueltig}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                {kurve && (
                  <>
                    <div className="tiles">
                      <ResultTile
                        label={`Sollwert für E_p (Quelle)${kurve.einheit ? ` [${kurve.einheit}]` : ''}`}
                        value={formatNumber(sollwert(kurve, d.ePulsQuelle), 4)}
                        tex={FORMULAS.sollKurve}
                        sub={d.ePulsQuelle !== undefined ? `E_p = ${formatSI(d.ePulsQuelle, 'J')} · f_K = ${formatSI(kurve.fKurve, 'Hz')}` : 'E_p bzw. P_avg eingeben'}
                        warn={d.ePulsQuelle !== undefined && sollwert(kurve, d.ePulsQuelle) === undefined ? 'außerhalb der Kurve' : undefined}
                      />
                    </div>
                    {d.fEff !== undefined && frequenzWeichtAb(kurve, d.fEff) && (
                      <p className="field-hint">Rechner-f_eff ({formatSI(d.fEff, 'Hz')}) weicht von der Frequenz der Kurve ab.</p>
                    )}
                    <h3 className="group-title">Umgekehrt: Sollwert → E_p</h3>
                    {field('kurveSoll', { placeholder: kurve.einheit ? `in ${kurve.einheit}` : undefined })}
                    <div className="tiles">
                      <ResultTile label="P_avg laut Kurve" value={formatSI(leistungBeiSoll(kurve.punkte, v.kurveSoll), 'W')} />
                      <ResultTile label="E_p laut Kurve" value={formatSI(pulsenergieBeiSoll(kurve.punkte, v.kurveSoll, kurve.fKurve), 'J')} />
                    </div>
                  </>
                )}
              </>
            ) : (
              <p className="muted small">
                Noch keine Leistungskurve: im Logbuch bei einem Versuch der Art PWR unter „Leistungsmessung“ die Stützpunkte einfügen.
              </p>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Kaustik</h2>
              <button type="button" className="btn btn-small" aria-expanded={plotOpen} onClick={() => setPlotOpen((o) => !o)}>
                {plotOpen ? 'Einklappen' : 'Aufklappen'}
              </button>
            </div>
            {plotOpen &&
              (d.w0 !== undefined && d.zR !== undefined ? (
                <>
                  <Segmented
                    label="Darstellung"
                    value={s.showFluence ? 'F' : 'w'}
                    options={[
                      ['w', 'Strahlradius w(z)'],
                      ['F', 'Fluenz F₀(z)'],
                    ]}
                    onChange={(x) => update((st) => ({ ...st, showFluence: x === 'F' }))}
                  />
                  {s.showFluence && d.ePuls === undefined ? (
                    <p className="muted">Für die Fluenz Pulsenergie oder Leistung und Repetitionsrate eingeben.</p>
                  ) : (
                    <CausticPlot
                      key={themeVersion}
                      w0={d.w0}
                      zR={d.zR}
                      fokuslage={v.z}
                      ePuls={d.ePuls}
                      fth={d.fthEff}
                      showFluence={s.showFluence}
                    />
                  )}
                </>
              ) : (
                <p className="muted">Für die Kaustik Wellenlänge und Fokusradius (bzw. Brennweite und w_L) eingeben.</p>
              ))}
          </section>

          <TransferPanel state={s} derived={d} optikW0Datenblatt={optik?.w0Datenblatt} />
        </div>
      </div>
    </div>
  );
}
