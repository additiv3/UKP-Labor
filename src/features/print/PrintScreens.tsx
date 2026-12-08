import { useEffect, type ReactNode } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { componentsRepo, experimentsRepo, materialsRepo, samplesRepo, seriesRepo, systemsRepo, versuchsartenRepo } from '../../data/repos';
import { probeLabel } from '../../data/labels';
import type { Experiment, RasterParameter } from '../../data/types';
import { erwarteteLeistung, kalibrierungText, kurveFuerVersuch, sollwert, type Leistungskurve } from '../../core/leistungskurve';
import { kalibrierPunkte, abweichung } from '../../core/physics/kalibrierung';
import { OBJEKT_LABEL, planZeit, teilfeldName, teilfeldText, versuchsPlan, type PlanZeile } from '../../core/teilfelder';
import { formatRasterWert } from '../../core/raster';
import { compareByVersuchsId, formatDateDe } from '../../core/logbook';
import { formatIn, formatNumber, formatSI } from '../../core/physics/units';
import { MESSORT_LABEL, SERIES_STATUS_LABEL, STATUS_LABEL } from '../logbook/labels';
import { pickerDivider } from '../../core/physics/pulsepicker';
import { derivedRows, paramRows, type Row } from './printRows';

/** Druckseite: helles Papierlayout, Werkzeugleiste nur am Bildschirm. */
function PrintPage({ title, back, className, children }: { title: string; back: string; className?: string; children: ReactNode }) {
  const navigate = useNavigate();
  useEffect(() => {
    const prev = document.title;
    document.title = title;
    return () => {
      document.title = prev;
    };
  }, [title]);
  return (
    <div className="print-page">
      <div className="print-toolbar">
        <button type="button" className="btn" onClick={() => navigate(back)}>
          ← Zurück
        </button>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          Drucken / PDF
        </button>
      </div>
      <article className={`paper${className ? ` ${className}` : ''}`}>
        {children}
        <footer className="paper-foot">
          UKP-Labor {__APP_VERSION__} · gedruckt am {formatDateDe(new Date().toISOString())}
        </footer>
      </article>
    </div>
  );
}

function RowTable({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return <p className="paper-muted">–</p>;
  return (
    <table className="paper-kv">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <th>{k}</th>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function NotFound({ what }: { what: string }) {
  return (
    <div className="print-page">
      <p>
        {what} nicht gefunden. <Link to="/logbuch">Zum Logbuch</Link>
      </p>
    </div>
  );
}

function PrintExperiment() {
  const { experimentId = '' } = useParams();
  const data = useLiveQuery(async () => {
    const e = await experimentsRepo.get(experimentId);
    if (!e) return { e };
    const [art, station, series, system, laser, optik, scanner, material, sample] = await Promise.all([
      e.versuchsartId ? versuchsartenRepo.get(e.versuchsartId) : undefined,
      e.stationId ? componentsRepo.get(e.stationId) : undefined,
      seriesRepo.get(e.seriesId),
      e.systemId ? systemsRepo.get(e.systemId) : undefined,
      e.laserId ? componentsRepo.get(e.laserId) : undefined,
      e.optikId ? componentsRepo.get(e.optikId) : undefined,
      e.scannerId ? componentsRepo.get(e.scannerId) : undefined,
      e.materialId ? materialsRepo.get(e.materialId) : undefined,
      e.sampleId ? samplesRepo.get(e.sampleId) : undefined,
    ]);
    const geraet = e.messung?.geraetId ? await componentsRepo.get(e.messung.geraetId) : undefined;
    const kurve = kurveFuerVersuch(e, await experimentsRepo.all());
    return { e, art, station, series, system, laser, optik, scanner, material, sample, geraet, kurve };
  }, [experimentId]);
  if (!data) return null;
  const { e } = data;
  if (!e || e.deleted) return <NotFound what="Versuch" />;

  const head: Row[] = (
    [
      ['Versuchsart', data.art ? `${data.art.kuerzel} · ${data.art.name}` : undefined],
      ['Reihe', data.series ? `${data.series.code} ${data.series.titel}`.trim() : undefined],
      ['Datum', formatDateDe(e.datum)],
      ['Status', STATUS_LABEL[e.status]],
      ['Anlage', data.system?.name],
      ['Station', data.station?.name],
      ['Laser', data.laser?.name],
      ['Optik', data.optik?.name],
      ['Scanner', data.scanner?.name],
      ['Werkstoff', data.material ? `${data.material.name} (${data.material.kurz})` : undefined],
      ['Probe', data.sample ? probeLabel(data.sample) : undefined],
      ['Feld auf der Probe', e.probenFeld],
      ['Bezug', e.bezug?.length ? e.bezug.join(', ') : undefined],
      ['Tags', e.tags.length ? e.tags.join(', ') : undefined],
    ] as [string, string | undefined][]
  ).filter((r): r is Row => r[1] !== undefined && r[1] !== '');
  const m = e.messung;
  const messung: Row[] = (
    [
      ['Messgerät', [data.geraet?.name, m?.geraet].filter(Boolean).join(', ') || undefined],
      ['Messort', m?.ort ? MESSORT_LABEL[m.ort] : undefined],
      ['Sollgröße', m?.sollgroesse],
      ['Sollwerte', m?.sollwerte],
      ['Datei der Kurve', m?.datei],
    ] as [string, string | undefined][]
  ).filter((r): r is Row => r[1] !== undefined && r[1] !== '');
  const der = derivedRows(e);

  return (
    <PrintPage title={`Versuch ${e.versuchsId}`} back={`/logbuch/v/${e.id}`}>
      <header className="paper-head">
        <span className="paper-muted">UKP-Labor · Versuch</span>
        <h1>{e.versuchsId}</h1>
      </header>
      <RowTable rows={head} />
      {messung.length > 0 && (
        <>
          <h2>Leistungsmessung</h2>
          <RowTable rows={messung} />
        </>
      )}
      {e.kalibrierung && <KalibrierungPrint e={e} />}
      {e.tagesCheck && (
        <>
          <h2>Tages-Check</h2>
          <RowTable rows={tagesCheckRows(e, data.kurve)} />
        </>
      )}
      <h2>Eingestellte Parameter</h2>
      <RowTable rows={paramRows(e.params)} />
      <h2>Abgeleitete Werte</h2>
      <RowTable rows={der.rows} />
      <p className="paper-muted">
        Formelversion {der.formelVersion}
        {der.gespeichert ? ' (Snapshot beim Speichern)' : ' (neu berechnet)'}
      </p>
      <h2>Bemerkung</h2>
      <p className="paper-text">{e.bemerkung?.trim() || '–'}</p>
    </PrintPage>
  );
}

/** Tages-Check als Zeilen (Fokus, Marken, je Kontrollmessung Soll/gemessen/erwartet). */
function tagesCheckRows(e: Experiment, kurve: Leistungskurve | undefined): Row[] {
  const t = e.tagesCheck;
  const rows: Row[] = [];
  if (t?.fokusZ0 !== undefined) rows.push(['Fokus z₀ (Achsposition)', formatIn(t.fokusZ0, 'length', 'mm')]);
  if (t?.fokusNotiz) rows.push(['Fokus bestimmt mit', t.fokusNotiz]);
  if (t?.marken) rows.push(['Orientierungsmarken', t.marken]);
  const einheit = kurve?.einheit ? ` ${kurve.einheit}` : '';
  (t?.kontrolle ?? []).forEach((c, i) => {
    const pErw = erwarteteLeistung(kurve, c.soll ?? sollwert(kurve, c.ePuls));
    const abw = abweichung(c.pGemessen, pErw);
    const teile = [
      c.ePuls !== undefined ? `E_p ${formatSI(c.ePuls, 'J')}` : undefined,
      c.soll !== undefined ? `Soll ${formatNumber(c.soll)}${einheit}` : undefined,
      c.pGemessen !== undefined ? `gemessen ${formatSI(c.pGemessen, 'W')}` : undefined,
      pErw !== undefined ? `erwartet ${formatSI(pErw, 'W')}` : undefined,
      abw !== undefined ? `Abweichung ${abw > 0 ? '+' : ''}${formatNumber(abw * 100, 3)} %` : undefined,
    ].filter(Boolean);
    if (teile.length) rows.push([`Leistungskontrolle ${i + 1}`, teile.join(', ')]);
  });
  return rows;
}

/** Leistungskurve eines PWR-Versuchs: Kurztext und Stützpunkte. */
function KalibrierungPrint({ e }: { e: Experiment }) {
  const k = e.kalibrierung;
  const punkte = kalibrierPunkte(k?.punkte);
  const f = e.params.fRep !== undefined ? e.params.fRep / (pickerDivider(e.params.ppTeiler) ?? 1) : undefined;
  return (
    <>
      <h2>Leistungskurve</h2>
      <p className="paper-text">{kalibrierungText(k) ?? '–'}</p>
      {punkte.length > 0 && (
        <table className="paper-table">
          <thead>
            <tr>
              <th>Sollwert{k?.einheit ? ` [${k.einheit}]` : ''}</th>
              <th>P_avg</th>
              <th>E_p bei {f !== undefined ? formatSI(f, 'Hz') : 'f_K'}</th>
            </tr>
          </thead>
          <tbody>
            {punkte.map((q) => (
              <tr key={q.soll}>
                <td className="num">{formatNumber(q.soll)}</td>
                <td className="num">{formatSI(q.p, 'W')}</td>
                <td className="num">{f ? formatSI(q.p / f, 'J') : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/** Kernparameter einer Zeile der Reihentabelle. */
function seriesCells(e: Experiment): string[] {
  const p = e.params;
  const w = e.abgeleitet?.werte;
  const f0 = w?.F0z ?? w?.F0;
  return [
    p.lambda !== undefined ? formatIn(p.lambda, 'wavelength', undefined, 4) : '',
    p.tau !== undefined ? formatSI(p.tau, 's', 3) : '',
    p.ePuls !== undefined ? formatSI(p.ePuls, 'J', 3) : p.pAvg !== undefined ? formatSI(p.pAvg, 'W', 3) : '',
    p.fRep !== undefined ? `${formatSI(p.fRep, 'Hz', 3)}${pickerDivider(p.ppTeiler) ? ` ÷${pickerDivider(p.ppTeiler)}` : ''}` : '',
    p.burst?.anzahl !== undefined && p.burst.anzahl >= 2 ? formatNumber(p.burst.anzahl) : '',
    p.v !== undefined ? formatIn(p.v, 'velocity', undefined, 3) : '',
    p.hatch !== undefined ? formatSI(p.hatch, 'm', 3) : '',
    p.nPulse !== undefined ? formatNumber(p.nPulse) : '',
    f0 !== undefined ? formatIn(f0, 'fluence', 'J/cm²', 3) : '',
  ];
}

const SERIES_COLS = ['λ', 'τ', 'E_p / P', 'f_rep', 'n Burst', 'v', 'h', 'N', 'F₀'];

function PrintSeries() {
  const { seriesId = '' } = useParams();
  const data = useLiveQuery(async () => {
    const s = await seriesRepo.get(seriesId);
    const exps = s ? (await experimentsRepo.bySeries(seriesId)).sort(compareByVersuchsId) : [];
    const mats = new Map((await materialsRepo.list()).map((m) => [m.id, m]));
    const arten = new Map((await versuchsartenRepo.table.toArray()).map((a) => [a.id, a]));
    const proben = new Map((await samplesRepo.table.toArray()).map((p) => [p.id, p]));
    return { s, exps, mats, arten, proben };
  }, [seriesId]);
  if (!data) return null;
  const { s, exps, mats, arten, proben } = data;
  if (!s || s.deleted) return <NotFound what="Versuchsreihe" />;

  return (
    <PrintPage title={`Reihe ${s.code}`} back={`/logbuch/r/${s.id}`} className="paper-series">
      <header className="paper-head">
        <span className="paper-muted">UKP-Labor · Versuchsreihe</span>
        <h1>
          {s.code} {s.titel}
        </h1>
      </header>
      <RowTable
        rows={(
          [
            ['Status', SERIES_STATUS_LABEL[s.status]],
            ['Versuche', String(exps.length)],
            ['Ziel', s.ziel],
            ['Notizen', s.notizen],
          ] as [string, string | undefined][]
        ).filter((r): r is Row => r[1] !== undefined && r[1].trim() !== '')}
      />
      {exps.length === 0 ? (
        <p className="paper-muted">Noch keine Versuche.</p>
      ) : (
        <table className="paper-table">
          <thead>
            <tr>
              <th>Versuchs-ID</th>
              <th>Datum</th>
              <th>Status</th>
              <th>Art</th>
              <th>Werkstoff</th>
              <th>Probe</th>
              {SERIES_COLS.map((c) => (
                <th key={c}>{c}</th>
              ))}
              <th>Bemerkung</th>
            </tr>
          </thead>
          <tbody>
            {exps.map((e) => (
              <tr key={e.id}>
                <th>{e.versuchsId}</th>
                <td>{formatDateDe(e.datum)}</td>
                <td>{STATUS_LABEL[e.status]}</td>
                <td>{e.versuchsartId ? (arten.get(e.versuchsartId)?.kuerzel ?? '') : ''}</td>
                <td>{e.materialId ? (mats.get(e.materialId)?.kurz ?? '') : ''}</td>
                <td>{[e.sampleId ? proben.get(e.sampleId)?.probenId : undefined, e.probenFeld].filter(Boolean).join(' ')}</td>
                {seriesCells(e).map((c, i) => (
                  <td key={i} className="num">
                    {c}
                  </td>
                ))}
                <td className="paper-note">{e.bemerkung ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="paper-muted">
        F₀ = Spitzenfluenz auf der Oberfläche aus dem gespeicherten Snapshot. E_p bzw. P wie eingegeben (bei Burst pro Burst).
        „÷N“ hinter f_rep = Pulspicker-Teiler.
      </p>
    </PrintPage>
  );
}

// ---------------------------------------------------------------- Laborblatt (Parameterplan)

interface PlanSpalte {
  kopf: string;
  wert: (z: PlanZeile) => number | undefined;
  text: (x: number) => string;
}

function planSpalten(einheit: string | undefined): PlanSpalte[] {
  return [
    { kopf: 'x [mm]', wert: (z) => z.x, text: (x) => formatNumber(x * 1e3) },
    { kopf: 'y [mm]', wert: (z) => z.y, text: (x) => formatNumber(x * 1e3) },
    { kopf: 'E_p', wert: (z) => z.d.ePulsQuelle, text: (x) => formatSI(x, 'J', 3) },
    { kopf: `Soll${einheit ? ` [${einheit}]` : ''}`, wert: (z) => z.soll, text: (x) => formatNumber(x, 4) },
    { kopf: 'F₀', wert: (z) => z.d.F0z ?? z.d.F0, text: (x) => formatIn(x, 'fluence', 'J/cm²', 3) },
    { kopf: 'z', wert: (z) => z.params.fokuslage || undefined, text: (x) => formatSI(x, 'm', 3) },
    { kopf: 'N', wert: (z) => z.params.nPulse, text: (x) => formatNumber(x) },
    { kopf: 'N_ü', wert: (z) => z.params.ueberfahrten, text: (x) => formatNumber(x) },
    { kopf: 'v', wert: (z) => z.params.v, text: (x) => formatIn(x, 'velocity', 'mm/s', 4) },
    { kopf: 'Δx', wert: (z) => z.params.pulsabstand ?? z.d.dx, text: (x) => formatSI(x, 'm', 3) },
    { kopf: 'h', wert: (z) => z.params.hatch, text: (x) => formatSI(x, 'm', 3) },
    { kopf: 'OL', wert: (z) => z.d.OL, text: (x) => `${formatNumber(x * 100, 3)} %` },
    { kopf: 'N₂D', wert: (z) => z.d.N2D, text: (x) => formatNumber(x, 4) },
    { kopf: 't netto', wert: (z) => z.t, text: (x) => formatSI(x, 's', 3) },
  ];
}

/** Achsbeschriftung im Raster: Wert der variierten Größe oder Spalten-/Zeilennummer. */
function achsKopf(param: RasterParameter | undefined, wert: number | undefined, fallback: string): string {
  return param && wert !== undefined ? formatRasterWert(param, wert) : fallback;
}

/** Raster eines Teilfelds (erste Kopie): Zeilen = y, Spalten = x, Zelle = Sollwert bzw. Kästchen zum Abhaken. */
function TeilfeldRaster({ zeilen, xParam, yParam }: { zeilen: PlanZeile[]; xParam?: RasterParameter; yParam?: RasterParameter }) {
  const k1 = zeilen.filter((z) => z.kopie === 1);
  const spalten = [...new Map(k1.map((z) => [z.spalte, z])).values()].sort((a, b) => a.spalte - b.spalte);
  const reihen = [...new Map(k1.map((z) => [z.zeile, z])).values()].sort((a, b) => a.zeile - b.zeile);
  if (spalten.length > 30) return <p className="paper-muted">Raster mit {spalten.length} Spalten – siehe Tabelle.</p>;
  const zelle = (zi: number, si: number) => k1.find((z) => z.zeile === zi && z.spalte === si);
  return (
    <table className="paper-table paper-grid">
      <thead>
        <tr>
          <th>{yParam || xParam ? `${yParam ? (yParam === 'wiederholung' ? 'Wdh.' : formatRasterWertKopf(yParam)) : ''} ↓ / ${xParam ? formatRasterWertKopf(xParam) : ''} →` : ''}</th>
          {spalten.map((s) => (
            <th key={s.spalte} className="num">
              {achsKopf(xParam, s.wx, `S${String(s.spalte).padStart(2, '0')}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {reihen.map((r) => (
          <tr key={r.zeile}>
            <th className="num">{achsKopf(yParam, r.wy, `Z${r.zeile}`)}</th>
            {spalten.map((s) => {
              const z = zelle(r.zeile, s.spalte);
              return (
                <td key={s.spalte} className="num">
                  {z?.soll !== undefined ? formatNumber(z.soll, 4) : '☐'}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function formatRasterWertKopf(p: RasterParameter): string {
  const sym: Partial<Record<RasterParameter, string>> = { ePuls: 'E_p', pAvg: 'P_avg', transmission: 'T', nPulse: 'N', ueberfahrten: 'N_ü', fokuslage: 'z', v: 'v', pulsabstand: 'Δx', hatch: 'h', pulsabstandHatch: 'Δx = h', fRep: 'f_rep', ppTeiler: 'N_PP', sonstig: 'Größe' };
  return sym[p] ?? p;
}

/** Laborblatt: Kopf, Tages-Check zum Ausfüllen, je Teilfeld Raster mit Sollwerten, darunter der ganze Plan zum Abhaken. */
function PrintPlan() {
  const { experimentId = '' } = useParams();
  const data = useLiveQuery(async () => {
    const e = await experimentsRepo.get(experimentId);
    if (!e) return { e };
    const [material, sample] = await Promise.all([
      e.materialId ? materialsRepo.get(e.materialId) : undefined,
      e.sampleId ? samplesRepo.get(e.sampleId) : undefined,
    ]);
    return { e, material, sample, kurve: kurveFuerVersuch(e, await experimentsRepo.all()) };
  }, [experimentId]);
  if (!data) return null;
  const { e, kurve } = data;
  if (!e || e.deleted) return <NotFound what="Versuch" />;
  const { zeilen, abgeschnitten } = versuchsPlan(e.params, { soll: kurve ? (x) => sollwert(kurve, x) : undefined });
  const cols = planSpalten(kurve?.einheit).filter((c) => zeilen.some((z) => c.wert(z) !== undefined));
  const zeit = planZeit(zeilen);
  const tfs = e.params.teilfelder ?? [];
  const head: Row[] = (
    [
      ['Datum', formatDateDe(e.datum)],
      ['Werkstoff', data.material ? `${data.material.name} (${data.material.kurz})` : undefined],
      ['Probe / Feld', [data.sample ? probeLabel(data.sample) : undefined, e.probenFeld].filter(Boolean).join(' · ') || undefined],
      ['Leistungskurve', kurve ? `${kurve.versuch.versuchsId}${kurve.fKurve !== undefined ? ` (f_K = ${formatSI(kurve.fKurve, 'Hz')})` : ''}${kurve.gueltig ? `, ${kurve.gueltig}` : ''}` : undefined],
      ['Objekte', `${formatNumber(zeilen.length)}${zeit.t > 0 ? ` · Netto-Zeit ≈ ${formatSI(zeit.t, 's', 3)}` : ''}`],
    ] as [string, string | undefined][]
  ).filter((r): r is Row => r[1] !== undefined && r[1] !== '');
  const t = e.tagesCheck;
  return (
    <PrintPage title={`Laborblatt ${e.versuchsId}`} back={`/logbuch/v/${e.id}`} className="paper-series">
      <header className="paper-head">
        <span className="paper-muted">UKP-Labor · Laborblatt / Parameterplan</span>
        <h1>{e.versuchsId}</h1>
      </header>
      <RowTable rows={head} />
      <h2>Tages-Check</h2>
      <table className="paper-kv">
        <tbody>
          <tr>
            <th>Fokus z₀ (Achsposition)</th>
            <td>{t?.fokusZ0 !== undefined ? formatIn(t.fokusZ0, 'length', 'mm') : '__________'}{t?.fokusNotiz ? ` · ${t.fokusNotiz}` : ''}</td>
          </tr>
          <tr>
            <th>Orientierungsmarken</th>
            <td>{t?.marken ?? '__________'}</td>
          </tr>
          <tr>
            <th>Leistungskontrolle (E_p · Soll · P gemessen)</th>
            <td>{t?.kontrolle?.length ? tagesCheckRows(e, kurve).filter(([k]) => k.startsWith('Leistungskontrolle')).map(([, v]) => v).join(' | ') : '__________ · __________ · __________'}</td>
          </tr>
        </tbody>
      </table>
      <h2>Grundeinstellung</h2>
      <RowTable rows={paramRows({ ...e.params, teilfelder: undefined })} />
      {tfs.map((tf, i) => {
        const z = zeilen.filter((r) => r.teilfeldId === tf.id);
        return (
          <section key={tf.id} className="paper-block">
            <h2>
              Teilfeld {teilfeldName(tf, i)}
              {tf.objekt ? ` · ${OBJEKT_LABEL[tf.objekt]}` : ''}
            </h2>
            <p className="paper-text">{teilfeldText(tf, i)}</p>
            {tf.kopien !== undefined && tf.kopien > 1 && <p className="paper-muted">Raster der ersten Kopie; {formatNumber(tf.kopien)} Kopien insgesamt.</p>}
            {z.length > 0 && <TeilfeldRaster zeilen={z} xParam={tf.x?.parameter} yParam={tf.y?.parameter} />}
          </section>
        );
      })}
      {zeilen.length > 0 && (
        <>
          <h2>Parameterplan</h2>
          {abgeschnitten && <p className="paper-muted">Gekürzt auf 5000 Objekte.</p>}
          <table className="paper-table">
            <thead>
              <tr>
                <th>Objekt</th>
                {cols.map((c) => (
                  <th key={c.kopf}>{c.kopf}</th>
                ))}
                <th>✓</th>
              </tr>
            </thead>
            <tbody>
              {zeilen.map((z) => (
                <tr key={z.teilfeldId + z.objekt}>
                  <th>{z.objekt}</th>
                  {cols.map((c) => {
                    const x = c.wert(z);
                    return (
                      <td key={c.kopf} className="num">
                        {x === undefined ? '' : c.text(x)}
                      </td>
                    );
                  })}
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
          <p className="paper-muted">
            E_p an der Quelle; Soll aus der Leistungskurve (linear interpoliert, leer = außerhalb). Zeit ohne Sprung-, Beschleunigungs- und
            Wartezeiten. Lage x/y: erstes Objekt oben links, Zeilen nach unten.
          </p>
        </>
      )}
      {zeilen.length === 0 && <p className="paper-muted">Keine Teilfelder beschrieben.</p>}
    </PrintPage>
  );
}

export function PrintRoot() {
  return (
    <Routes>
      <Route path="v/:experimentId" element={<PrintExperiment />} />
      <Route path="plan/:experimentId" element={<PrintPlan />} />
      <Route path="r/:seriesId" element={<PrintSeries />} />
      <Route path="*" element={<NotFound what="Seite" />} />
    </Routes>
  );
}
