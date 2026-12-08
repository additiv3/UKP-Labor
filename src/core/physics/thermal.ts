/**
 * Wärme: modellfreie Kenngrößen zur Einschätzung der Wärmeakkumulation (ab Formelversion 1.3).
 * Kein Akkumulationsmodell (Temperaturanstieg) – das folgt erst nach Prüfung der Primärquelle.
 *
 * Konvention der Diffusionslänge: l_th = √(κ·t) (manche Autoren verwenden 2√(κ·t); Faktor 2 beachten).
 */
import { ok, div, finite, type Num } from './util';

/** Temperaturleitfähigkeit κ = λ_th / (ρ · c_p)  [m²/s] */
export function thermalDiffusivity(lambdaTh: Num, rho: Num, cp: Num): Num {
  if (!(ok(lambdaTh) && ok(rho) && ok(cp)) || rho <= 0 || cp <= 0) return undefined;
  return finite(lambdaTh / (rho * cp));
}

/** Thermische Diffusionslänge l_th = √(κ · t)  [m] */
export function diffusionLength(kappa: Num, t: Num): Num {
  if (!(ok(kappa) && ok(t)) || kappa < 0 || t < 0) return undefined;
  return finite(Math.sqrt(kappa * t));
}

/** Pulsperiode t_P = 1 / f_eff  [s] (Zeit zwischen zwei Pulsen bzw. Bursts am Werkstück) */
export function pulsePeriod(fEff: Num): Num {
  return div(1, fEff);
}

/** Verweilzeit des Strahls über einem Punkt t_v = 2w / v  [s] (Zeit, in der ein Ort im Strahl liegt) */
export function dwellTime(w: Num, v: Num): Num {
  if (!ok(w)) return undefined;
  return div(2 * w, v);
}
