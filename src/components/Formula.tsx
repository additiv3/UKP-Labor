import { lazy, Suspense } from 'react';

/**
 * KaTeX (~260 kB) wird erst geladen, wenn eine Formel angezeigt wird (ⓘ, Notizen, Formelsammlung). Der Service Worker
 * cacht den Teil trotzdem vorab, offline funktioniert alles.
 */
const KatexFormula = lazy(() => import('./KatexFormula'));

/** KaTeX-Formel (lokal gebündelt, offline). */
export function Formula({ tex, display = false }: { tex: string; display?: boolean }) {
  return (
    <Suspense fallback={<span className="formula formula-loading" aria-busy="true" />}>
      <KatexFormula tex={tex} display={display} />
    </Suspense>
  );
}
