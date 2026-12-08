import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { litValuesRepo, materialsRepo, removeMaterialCascade, samplesRepo } from '../../data/repos';
import { MATERIAL_CLASSES, type Beleg, type LitGroesse, type Material, type MaterialClass } from '../../data/types';
import { LIT_GROESSE_LABEL, MATERIAL_CLASS_LABEL, probeLabel } from '../../data/labels';
import { BelegNumber } from '../equipment/BelegField';
import { thermalDiffusivity } from '../../core/physics/thermal';
import { CheckField, SelectField, TextArea, TextField } from '../../components/fields';
import { useAutosave } from '../../components/useAutosave';
import { SaveBadge } from '../../components/SaveBadge';
import { BackLink } from '../../components/MasterDetail';
import { formatLitConditions, formatLitValue } from './litFormat';
import { formatIn, formatSI, type Quantity } from '../../core/physics/units';
import { dickeWarnung } from '../../core/plausibility';

function MaterialForm({ material }: { material: Material }) {
  const { draft, change, status, error } = useAutosave(
    material,
    (d) =>
      materialsRepo.update(d.id, {
        name: d.name,
        kurz: d.kurz,
        klasse: d.klasse,
        bandluecke: d.bandluecke,
        brechungsindex: d.brechungsindex,
        dichte: d.dichte,
        waermeleitfaehigkeit: d.waermeleitfaehigkeit,
        waermekapazitaet: d.waermekapazitaet,
        schmelzTemp: d.schmelzTemp,
        notizen: d.notizen,
        belege: d.belege && Object.keys(d.belege).length ? d.belege : undefined,
      }),
    (d) =>
      d.name.trim() === ''
        ? 'Name fehlt'
        : /[\s-]/.test(d.kurz)
          ? 'Kürzel ohne Leerzeichen und Bindestrich'
          : undefined,
  );
  const [units, setUnits] = useState<Record<string, string>>({});
  const [belegeEdit, setBelegeEdit] = useState(false);
  const u = (k: string) => ({ unit: units[k], onUnitChange: (x: string) => setUnits((s) => ({ ...s, [k]: x })) });
  type StoffKey = 'bandluecke' | 'brechungsindex' | 'dichte' | 'waermeleitfaehigkeit' | 'waermekapazitaet' | 'schmelzTemp';
  /** Stoffwert mit Herkunft (Beleg je Feldname, leerer Beleg wird entfernt). */
  const stoff = (k: StoffKey, label: string, symbol: string, quantity: Quantity) => (
    <BelegNumber
      label={label}
      symbol={symbol}
      quantity={quantity}
      value={draft[k]}
      {...u(k)}
      onChange={(v) => change((d) => ({ ...d, [k]: v }))}
      beleg={draft.belege?.[k]}
      edit={belegeEdit}
      onBeleg={(b: Beleg) =>
        change((d) => {
          // leerer Beleg wird entfernt
          const rest = Object.fromEntries(Object.entries(d.belege ?? {}).filter(([key]) => key !== k));
          return { ...d, belege: b.unbestaetigt || b.quelle ? { ...rest, [k]: b } : rest };
        })
      }
    />
  );
  const kappa = thermalDiffusivity(draft.waermeleitfaehigkeit, draft.dichte, draft.waermekapazitaet);

  return (
    <section className="card">
      <div className="card-head">
        <h2>Werkstoff</h2>
        <SaveBadge status={status} error={error} />
      </div>
      <TextField label="Name" required value={draft.name} onChange={(v) => change((d) => ({ ...d, name: v ?? '' }))} />
      <div className="two-col">
        <TextField
          label="Kürzel (Proben-ID)"
          value={draft.kurz}
          placeholder="z. B. Si"
          hint="z. B. Si-001; bestehende Proben-IDs bleiben bei Änderung"
          error={/[\s-]/.test(draft.kurz) ? 'Ohne Leerzeichen/Bindestrich' : undefined}
          onChange={(v) => change((d) => ({ ...d, kurz: v ?? '' }))}
        />
        <SelectField<MaterialClass>
          label="Klasse"
          value={draft.klasse}
          options={MATERIAL_CLASSES.map((k) => [k, MATERIAL_CLASS_LABEL[k]] as const)}
          onChange={(v) => v && change((d) => ({ ...d, klasse: v }))}
        />
      </div>
      <p className="muted small">Stoffdaten nur mit Quelle eintragen (je Wert als Beleg, in den Notizen oder als Literaturwert).</p>
      <CheckField label="Belege bearbeiten (Quelle, unbestätigt)" checked={belegeEdit} onChange={setBelegeEdit} />
      <div className="two-col">
        {stoff('bandluecke', 'Bandlücke', 'E_g', 'bandgap')}
        {stoff('brechungsindex', 'Brechungsindex', 'n', 'none')}
        {stoff('dichte', 'Dichte', 'ρ', 'density')}
        {stoff('waermeleitfaehigkeit', 'Wärmeleitfähigkeit', 'λ_th', 'thermalConductivity')}
        {stoff('waermekapazitaet', 'Spez. Wärmekapazität', 'c_p', 'heatCapacity')}
        {stoff('schmelzTemp', 'Schmelz-/Erweichungstemperatur', 'T_m', 'temperature')}
      </div>
      <p className="muted small">
        Temperaturleitfähigkeit κ = λ_th / (ρ c_p):{' '}
        {kappa !== undefined ? <strong>{formatIn(kappa, 'diffusivity', 'mm²/s')}</strong> : 'braucht λ_th, ρ und c_p'} – für die Wärmewerte
        im Versuch und im Rechner.
      </p>
      <TextArea label="Notizen (z. B. Absorption bei λ, Quellen)" value={draft.notizen} onChange={(v) => change((d) => ({ ...d, notizen: v }))} />
    </section>
  );
}

export function MaterialDetail() {
  const { materialId = '' } = useParams();
  const navigate = useNavigate();
  const material = useLiveQuery(() => materialsRepo.get(materialId), [materialId]);
  const lit = useLiveQuery(() => litValuesRepo.byMaterial(materialId), [materialId]);
  const samples = useLiveQuery(() => samplesRepo.byMaterial(materialId), [materialId]);
  const [litGroesse, setLitGroesse] = useState<LitGroesse>('Fth');

  if (material === undefined || lit === undefined || samples === undefined) return null;
  if (material.deleted) return <p className="muted">Dieser Werkstoff wurde gelöscht.</p>;

  const addLit = () => navigate(`/material/${materialId}/literatur/neu?groesse=${litGroesse}`);
  const addSample = async () => {
    if (!material.kurz.trim()) {
      window.alert('Der Werkstoff braucht ein Kürzel – daraus entsteht die Proben-ID (z. B. FS-001).');
      return;
    }
    const s = await samplesRepo.createForMaterial(materialId);
    navigate(`/material/${materialId}/proben/${s.id}`);
  };
  const remove = async () => {
    if (!window.confirm(`Werkstoff „${material.name}“ mit Literaturwerten und Proben löschen?`)) return;
    await removeMaterialCascade(materialId);
    navigate('/material');
  };

  const litSorted = [...lit].sort((a, b) => a.groesse.localeCompare(b.groesse) || a.citekey.localeCompare(b.citekey));

  return (
    <div className="stack">
      <BackLink to="/material" label="Werkstoffe" />
      <MaterialForm key={material.id} material={material} />

      <section className="card">
        <h2>Literaturwerte</h2>
        {litSorted.length === 0 ? (
          <p className="muted">Noch keine Literaturwerte. Jeder Wert braucht einen BibLaTeX-Citekey.</p>
        ) : (
          <ul className="list">
            {litSorted.map((l) => (
              <li key={l.id}>
                <Link to={`/material/${materialId}/literatur/${l.id}`} className="list-item list-link">
                  <div className="list-main">
                    <span className="list-title">
                      {LIT_GROESSE_LABEL[l.groesse]} = {formatLitValue(l)}
                    </span>
                    <span className="muted small">
                      [{l.citekey}] {formatLitConditions(l)}
                    </span>
                  </div>
                  <span aria-hidden="true">›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="row">
          <select aria-label="Größe" value={litGroesse} onChange={(e) => setLitGroesse(e.target.value as LitGroesse)}>
            {(Object.keys(LIT_GROESSE_LABEL) as LitGroesse[]).map((g) => (
              <option key={g} value={g}>
                {LIT_GROESSE_LABEL[g]}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary" onClick={addLit}>
            + Literaturwert
          </button>
        </div>
      </section>

      <section className="card">
        <h2>Proben / Chargen</h2>
        {samples.length === 0 ? (
          <p className="muted">Noch keine Proben.</p>
        ) : (
          <ul className="list">
            {samples.map((s) => (
              <li key={s.id}>
                <Link to={`/material/${materialId}/proben/${s.id}`} className="list-item list-link">
                  <div className="list-main">
                    <span className="list-title">{probeLabel(s)}</span>
                    <span className="muted small">
                      {[s.lieferant, s.charge && `Charge ${s.charge}`, s.dicke !== undefined && `d = ${formatSI(s.dicke, 'm')}${dickeWarnung(s.dicke) ? ' ⚠︎ Einheit prüfen' : ''}`, s.lagerort]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                  <span aria-hidden="true">›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="btn btn-primary" onClick={() => void addSample()}>
          + Probe
        </button>
      </section>

      <section className="card row wrap">
        <button type="button" className="btn btn-danger" onClick={() => void remove()}>
          Werkstoff löschen
        </button>
      </section>
    </div>
  );
}
