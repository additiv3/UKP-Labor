import { describe, expect, it } from 'vitest';
import { dickeWarnung } from './plausibility';

describe('Probendicke', () => {
  it('Backlog 20261125: FS-001 mit 4,8 µm statt ca. 2 mm wird gewarnt', () => {
    expect(dickeWarnung(4.8e-6)).toMatch(/Einheit prüfen/);
  });
  it('übliche Dicken ohne Warnung', () => {
    expect(dickeWarnung(undefined)).toBeUndefined();
    expect(dickeWarnung(2e-3)).toBeUndefined();
    expect(dickeWarnung(525e-6)).toBeUndefined();
    expect(dickeWarnung(10e-6)).toBeUndefined();
  });
  it('null, negativ und zu dick', () => {
    expect(dickeWarnung(0)).toMatch(/größer als 0/);
    expect(dickeWarnung(-1e-3)).toMatch(/größer als 0/);
    expect(dickeWarnung(0.2)).toMatch(/100 mm/);
  });
});
