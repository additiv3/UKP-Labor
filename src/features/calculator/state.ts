import type { DeriveInput } from '../../core/physics/derive';
import type { PulseProfile } from '../../core/physics/fluence';
import type { Quantity } from '../../core/physics/units';
import type { W0Quelle } from '../../data/types';

/** Eingabefelder des Rechners (Werte in SI). */
export const CALC_FIELDS = {
  lambda: { quantity: 'wavelength', label: 'Wellenlänge', symbol: 'λ' },
  tau: { quantity: 'time', label: 'Pulsdauer (FWHM)', symbol: 'τ' },
  pAvg: { quantity: 'power', label: 'Mittlere Leistung', symbol: 'P_avg' },
  ePuls: { quantity: 'energy', label: 'Pulsenergie', symbol: 'E_p' },
  fRep: { quantity: 'frequency', label: 'Repetitionsrate', symbol: 'f_rep' },
  ppTeiler: { quantity: 'none', label: 'Pulspicker-Teiler', symbol: 'N_PP' },
  burstN: { quantity: 'none', label: 'Sub-Pulse pro Burst', symbol: 'n' },
  fBurst: { quantity: 'frequency', label: 'Intra-Burst-Frequenz', symbol: 'f_burst' },
  transmission: { quantity: 'fraction', label: 'Abschwächung (Transmission)', symbol: 'T' },
  m2: { quantity: 'none', label: 'Strahlqualität', symbol: 'M²' },
  f: { quantity: 'focal', label: 'Brennweite', symbol: 'f' },
  wL: { quantity: 'length', label: 'Strahlradius an der Linse', symbol: 'w_L' },
  w0: { quantity: 'length', label: 'Fokusradius (1/e²)', symbol: 'w₀' },
  z: { quantity: 'length', label: 'Fokuslage (+ = über Oberfläche)', symbol: 'z' },
  v: { quantity: 'velocity', label: 'Scangeschwindigkeit', symbol: 'v' },
  hatch: { quantity: 'length', label: 'Hatch (Linienabstand)', symbol: 'h' },
  area: { quantity: 'area', label: 'Fläche', symbol: 'A' },
  nLayer: { quantity: 'none', label: 'Lagen / Überfahrten', symbol: 'N_layer' },
  fth: { quantity: 'fluence', label: 'Schwellfluenz F_th(1)', symbol: 'F_th' },
  delta: { quantity: 'length', label: 'Eindringtiefe', symbol: 'δ' },
  s: { quantity: 'none', label: 'Inkubationskoeffizient', symbol: 'S' },
  nPulse: { quantity: 'none', label: 'Pulszahl pro Ort', symbol: 'N' },
  zielF: { quantity: 'fluence', label: 'Zielfluenz (Spitze, Oberfläche)', symbol: 'F_ziel' },
  kappa: { quantity: 'diffusivity', label: 'Temperaturleitfähigkeit', symbol: 'κ' },
  kurveSoll: { quantity: 'none', label: 'Sollwert', symbol: 'U' },
} as const satisfies Record<string, { quantity: Quantity; label: string; symbol: string }>;

export type CalcField = keyof typeof CALC_FIELDS;

export interface CalcState {
  v: Partial<Record<CalcField, number>>;
  u: Partial<Record<CalcField, string>>;
  /** Welche Größe eingegeben wird: mittlere Leistung oder Pulsenergie */
  energyMode: 'pAvg' | 'ePuls';
  /** Fokusradius aus Optik berechnen oder direkt eingeben */
  w0Mode: 'optik' | 'direkt';
  /** Herkunft des direkt eingegebenen w₀ (z. B. „d2“ nach Übernahme aus dem D²-Fit); manuelle Änderung löscht sie */
  w0Quelle?: W0Quelle;
  profile: PulseProfile;
  showFluence: boolean;
  /** Gewählte Vorlagen (IDs aus Anlagen/Material) */
  preset: CalcPreset;
  /** Versuch mit Leistungskurve (UUID), ab 0.13 */
  kurveId?: string;
}

export interface CalcPreset {
  systemId?: string;
  laserId?: string;
  optikId?: string;
  scannerId?: string;
  materialId?: string;
}

/** Abweichende Standard-Einheiten je Feld (sonst erste Einheit der Größenart). */
export const DEFAULT_UNITS: Partial<Record<CalcField, string>> = {
  delta: 'nm',
  wL: 'mm',
  hatch: 'µm',
  area: 'mm²',
  fBurst: 'MHz',
  kappa: 'mm²/s',
};

export const INITIAL_CALC_STATE: CalcState = {
  v: { m2: 1 },
  u: {},
  energyMode: 'pAvg',
  w0Mode: 'optik',
  profile: 'gauss',
  showFluence: false,
  preset: {},
};

/** Rechnerzustand → Eingabe für den Rechenkern (gemeinsam für Parameter- und Burst-Seite). */
export function calcDeriveInput(s: CalcState): DeriveInput {
  const v = s.v;
  return {
    lambda: v.lambda,
    tau: v.tau,
    profile: s.profile,
    pAvg: s.energyMode === 'pAvg' ? v.pAvg : undefined,
    ePuls: s.energyMode === 'ePuls' ? v.ePuls : undefined,
    fRep: v.fRep,
    ppTeiler: v.ppTeiler,
    burstN: v.burstN,
    fBurst: v.fBurst,
    transmission: v.transmission,
    m2: v.m2,
    f: v.f,
    wL: v.wL,
    w0: s.w0Mode === 'direkt' ? v.w0 : undefined,
    z: v.z,
    v: v.v,
    hatch: v.hatch,
    fth: v.fth,
    delta: v.delta,
    s: v.s,
    nPulse: v.nPulse,
    area: v.area,
    nLayer: v.nLayer,
    kappa: v.kappa,
  };
}

/** Robust gegen veraltete/fremde gespeicherte Zustände. */
export function normalizeCalcState(raw: unknown): CalcState {
  if (typeof raw !== 'object' || raw === null) return INITIAL_CALC_STATE;
  const r = raw as Partial<CalcState>;
  const v: CalcState['v'] = {};
  const u: CalcState['u'] = {};
  for (const k of Object.keys(CALC_FIELDS) as CalcField[]) {
    const x = r.v?.[k];
    if (typeof x === 'number' && Number.isFinite(x)) v[k] = x;
    const y = r.u?.[k];
    if (typeof y === 'string') u[k] = y;
  }
  return {
    v,
    u,
    energyMode: r.energyMode === 'ePuls' ? 'ePuls' : 'pAvg',
    w0Mode: r.w0Mode === 'direkt' ? 'direkt' : 'optik',
    w0Quelle: (['datenblatt', 'berechnet', 'd2', 'geschaetzt'] as const).find((q) => q === r.w0Quelle),
    profile: r.profile === 'sech2' ? 'sech2' : 'gauss',
    showFluence: r.showFluence === true,
    preset: normalizePreset(r.preset),
    ...(typeof r.kurveId === 'string' ? { kurveId: r.kurveId } : {}),
  };
}

function normalizePreset(raw: unknown): CalcPreset {
  if (typeof raw !== 'object' || raw === null) return {};
  const out: CalcPreset = {};
  for (const k of ['systemId', 'laserId', 'optikId', 'scannerId', 'materialId'] as const) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}
