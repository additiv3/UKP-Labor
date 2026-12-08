import { useId, useState } from 'react';
import { Link } from 'react-router-dom';

/**
 * Liste von Versuchs-IDs (z. B. Bezug auf Kalibrierversuche). Bekannte IDs erscheinen als Link, unbekannte gelb
 * (der Versuch kann auf einem anderen Gerät liegen). Hinzufügen per Vorschlagsliste, Enter oder „+“.
 */
export function IdListField(p: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  /** Vorschläge (Versuchs-IDs) */
  options: string[];
  /** Versuchs-ID → UUID des Versuchs (für den Link), sonst undefined */
  resolve: (versuchsId: string) => string | undefined;
  placeholder?: string;
  hint?: string;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const add = (raw: string) => {
    const neu = raw
      .split(/[,;\s]+/)
      .map((t) => t.trim())
      .filter((t) => t !== '' && !p.value.includes(t));
    if (neu.length) p.onChange([...p.value, ...new Set(neu)]);
    setText('');
  };
  const unbekannt = p.value.filter((v) => !p.resolve(v));
  return (
    <div className="field">
      <label htmlFor={id}>{p.label}</label>
      {p.value.length > 0 && (
        <div className="chips id-chips">
          {p.value.map((v) => {
            const uid = p.resolve(v);
            return (
              <span key={v} className={`chip id-chip${uid ? '' : ' is-warn'}`}>
                {uid ? <Link to={`/logbuch/v/${uid}`}>{v}</Link> : v}
                <button type="button" className="chip-x" aria-label={`${v} entfernen`} onClick={() => p.onChange(p.value.filter((x) => x !== v))}>
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}
      <div className="row">
        <input
          id={id}
          className="grow"
          list={`${id}-list`}
          value={text}
          autoComplete="off"
          placeholder={p.placeholder}
          onChange={(e) => {
            const v = e.target.value;
            // Auswahl aus der Vorschlagsliste übernimmt direkt
            if (p.options.includes(v)) add(v);
            else setText(v);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(text);
            }
          }}
        />
        <button type="button" className="btn" aria-label={`${p.label}: hinzufügen`} disabled={text.trim() === ''} onClick={() => add(text)}>
          +
        </button>
      </div>
      <datalist id={`${id}-list`}>
        {p.options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
      {unbekannt.length > 0 ? (
        <div className="field-warn">
          {unbekannt.join(', ')} hier nicht gefunden (anderes Gerät oder Tippfehler?) – bleibt als Text.
        </div>
      ) : (
        p.hint && <div className="field-hint">{p.hint}</div>
      )}
    </div>
  );
}
