import { describe, expect, it } from 'vitest';
import { diffusionLength, dwellTime, pulsePeriod, thermalDiffusivity } from './thermal';
import { derive } from './derive';
import { expectRel } from './testUtils';

// Referenzwerte docs/04_formeln.md, Abschnitt Wärme: Quarzglas-ähnlich λ_th = 1,38 W/(m·K), ρ = 2200 kg/m³, c_p = 750 J/(kg·K)
const KAPPA = 1.38 / (2200 * 750);

describe('Wärme (Formelversion 1.3)', () => {
  it('Temperaturleitfähigkeit κ = λ_th / (ρ c_p)', () => {
    expectRel(thermalDiffusivity(1.38, 2200, 750), 8.363636e-7, 1e-6);
    expect(thermalDiffusivity(1.38, 0, 750)).toBeUndefined();
    expect(thermalDiffusivity(1.38, 2200, undefined)).toBeUndefined();
  });
  it('Diffusionslänge l_th = √(κ t), Pulsperiode, Verweilzeit', () => {
    expectRel(pulsePeriod(300e3), 3.333333e-6, 1e-6);
    expectRel(diffusionLength(KAPPA, 1 / 300e3), 1.669694e-6, 1e-6);
    expectRel(diffusionLength(KAPPA, 290e-15), 4.924890e-10, 1e-6);
    expect(diffusionLength(KAPPA, -1)).toBeUndefined();
    expectRel(dwellTime(7.73e-6, 0.6), 2.576667e-5, 1e-6);
    expect(dwellTime(7.73e-6, 0)).toBeUndefined();
    expect(pulsePeriod(0)).toBeUndefined();
  });
  it('derive: Wärmewerte nur mit κ, Verhältnis l_th / w(z) mit f_eff', () => {
    const base = { lambda: 1030e-9, tau: 290e-15, fRep: 300e3, w0: 7.73e-6, ePuls: 4e-6, v: 0.6 };
    const d = derive({ ...base, kappa: KAPPA });
    expectRel(d.tPeriode, 3.333333e-6, 1e-6);
    expectRel(d.lthPeriode, 1.669694e-6, 1e-6);
    expectRel(d.lthVerhaeltnis, 0.2160018, 1e-6);
    expectRel(d.lthTau, 4.924890e-10, 1e-6);
    expectRel(d.tVerweil, 2.576667e-5, 1e-6);
    const ohne = derive(base);
    expect(ohne.lthPeriode).toBeUndefined();
    expect(ohne.lthVerhaeltnis).toBeUndefined();
    expectRel(ohne.tPeriode, 3.333333e-6, 1e-6);
    // Pulspicker: Periode aus f_eff
    expectRel(derive({ ...base, ppTeiler: 30, kappa: KAPPA }).tPeriode, 1e-4, 1e-9);
  });
});
