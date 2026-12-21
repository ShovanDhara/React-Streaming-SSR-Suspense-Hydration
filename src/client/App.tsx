import { Suspense, lazy, useEffect, useState } from 'react';
import type { InitialData, DemoMode } from '../shared/types';
import { ErrorBoundary } from './ErrorBoundary';
import { DeferredPanel } from './DeferredPanel';

const LazyReviews = lazy(() => import('./LazyReviews'));

function Skeleton({ label }: { label: string }) {
  return <section className="panel skeleton" aria-label={`${label} loading`}><span className="pulse" />Loading {label}…</section>;
}

function HydrationStatus() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
    performance.mark('app-hydrated');
    window.dispatchEvent(new CustomEvent('app:hydrated'));
  }, []);
  return <span className={hydrated ? 'status ready' : 'status'} data-testid="hydration-status">{hydrated ? 'Hydrated' : 'Server HTML'}</span>;
}

function ProductSection({ data }: { data: InitialData }) {
  return <DeferredPanel title="Product details">{data.product.name} — ${data.product.price}. {data.product.description}</DeferredPanel>;
}

function ReviewsSection({ data }: { data: InitialData }) {
  return <DeferredPanel title="Reviews">{data.reviews.map((review) => `${review.author}: ${review.body}`).join(' | ')}</DeferredPanel>;
}

function RecommendationsSection({ data }: { data: InitialData }) {
  return <DeferredPanel title="Recommendations">{data.recommendations.map((item) => item.name).join(', ')}</DeferredPanel>;
}

function MismatchDemo() {
  // Intentionally incorrect: server and client can produce different initial output.
  return <p data-testid="mismatch-value">Initial render timestamp: {Date.now()}</p>;
}

function ThrowingDemo() {
  throw new Error('Intentional render failure for the error-boundary demonstration.');
}

export function App({ data, mode = 'normal' }: { data: InitialData; mode?: DemoMode }) {
  const [showLazy, setShowLazy] = useState(false);
  return (
    <main className="container">
      <header className="hero">
        <div><p className="eyebrow">STAFF FRONTEND ENGINEERING LAB</p><h1>React Streaming SSR Playground</h1><p>Explore progressive HTML delivery, Suspense boundaries, hydration and failure modes.</p></div>
        <HydrationStatus />
      </header>

      <section className="metrics" aria-label="Rendering lifecycle">
        <div><strong>SSR</strong><span>Server-generated HTML</span></div>
        <div><strong>Suspense</strong><span>Independent boundaries</span></div>
        <div><strong>Hydration</strong><span>DOM becomes interactive</span></div>
      </section>

      <div className="grid">
        <ErrorBoundary><ProductSection data={data} /></ErrorBoundary>
        <ErrorBoundary><ReviewsSection data={data} /></ErrorBoundary>
        <ErrorBoundary><RecommendationsSection data={data} /></ErrorBoundary>
      </div>

      <section className="panel">
        <h2>Selective hydration / code-splitting lab</h2>
        <p>Load a separately bundled component. Use Network throttling and click its counter after the component becomes visible.</p>
        <button type="button" onClick={() => setShowLazy(true)}>Load lazy interactive boundary</button>
        {showLazy && <Suspense fallback={<Skeleton label="lazy reviews JavaScript" />}><LazyReviews /></Suspense>}
      </section>

      {mode === 'mismatch' && <section className="panel warning"><h2>Intentional hydration mismatch</h2><MismatchDemo /></section>}
      {mode === 'error' && <section className="panel"><h2>Error boundary lab</h2><ErrorBoundary><ThrowingDemo /></ErrorBoundary></section>}

      <footer>Request <code>{data.requestId}</code> · Server rendered at <time>{data.serverRenderedAt}</time></footer>
    </main>
  );
}

export function readMode(search: string): DemoMode {
  const mode = new URLSearchParams(search).get('demo');
  return mode === 'mismatch' || mode === 'error' ? mode : 'normal';
}
