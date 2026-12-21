# React Streaming SSR Playground

A React 19 + TypeScript learning POC for streaming server rendering, Suspense boundaries, hydration, error recovery and performance instrumentation. It uses Fastify on Node.js and Vite for development/build tooling.

> Learning POC, not a production-ready framework. The server intentionally keeps the implementation visible. Before production use, complete the hardening checklist below and validate the exact runtime behaviour under your deployment proxy/CDN.

## Requirements

- Node.js 22 LTS recommended
- npm 10+

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Demo routes

- `/` — normal SSR and hydration
- `/?demo=mismatch` — deliberately non-deterministic initial render; inspect the browser console and React recoverable hydration errors
- `/?demo=error` — component render failure caught by an Error Boundary

Use Chrome DevTools Network throttling (Slow 3G), disable cache, and inspect the document response. The data providers have independent artificial latency; all three requests are started in parallel before rendering. For a true boundary-by-boundary streaming exercise, move the data promises into Suspense-aware resources in the next lab described below.

## Important architecture notes

### Streaming and Suspense

`src/server/entry-server.tsx` uses React's `renderToPipeableStream`. The React tree is rendered with Suspense support and React can emit fallbacks and later completed boundary content. The demo's lazy code-split panel demonstrates a client-side Suspense boundary; it is not a substitute for a server data Suspense boundary.

### Hydration

`src/client/entry-client.tsx` calls `hydrateRoot` against server-generated markup. The initial data is serialized into the response and made available as `window.__INITIAL_DATA__`. The serialization escapes `<` to reduce the risk of closing the script element through untrusted content. Keep user-specific HTML private and do not put secrets in hydration payloads.

### Selective hydration and event replay

These are React runtime behaviours around Suspense boundaries. The POC provides a lazy boundary to inspect code loading and hydration scheduling. Event replay is not manually implemented: React can prioritise hydration and replay supported discrete events for dehydrated boundaries. Do not assume every event or browser interaction can be replayed.

### Metrics

The client records `app-hydrated` and a `hydration-duration` Performance measure. Use the Performance panel and Web Vitals tooling to measure LCP and INP. TTFB/FCP/LCP/INP should be captured from browser performance entries or a RUM integration; do not infer them from server render duration.

## Commands

```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
npm start
```

## Suggested advanced labs

1. **True data Suspense:** implement a request-scoped promise cache and a `use()`-based resource; start independent fetches before rendering; compare parallel fetches with a parent-child waterfall.
2. **Streaming boundary timing:** put each data promise behind a separate Suspense boundary and observe fallback and completed HTML in the document response.
3. **Selective hydration:** add two independently lazy-loaded boundaries; throttle CPU/network; interact with one boundary before the other is hydrated; inspect event replay and hydration priority.
4. **Backpressure:** use `renderToPipeableStream` with a real Node writable destination and measure `write()` return values, `drain`, and memory under slow clients.
5. **Abort:** connect request abort signals to data fetches; test browser navigation away and proxy timeouts.
6. **CSP:** use a cryptographically random per-response nonce, propagate it to React's generated scripts and validate CSP in a real browser. Current server nonce handling is a teaching scaffold and needs end-to-end verification.
7. **Caching:** add explicit public/private route policies, `Vary` semantics and CDN tests. Never share-cache personalised HTML.
8. **Observability:** emit request ID, shell-ready, all-ready, first-byte, stream-finished, abort and error events. Add RUM for LCP/INP and correlate with server traces.
9. **SEO/bots:** compare `onShellReady` and `onAllReady` policies for crawlers; validate canonical URLs, metadata, structured data and status codes.
10. **Load testing:** test concurrency, slow consumers, worker saturation, heap growth and graceful shutdown.

## Production hardening checklist

- [ ] Make SSR stream lifecycle explicit; handle `onShellReady`, `onShellError`, `onAllReady`, `onError` and abort.
- [ ] Do not manually splice HTML around a React stream without tests for every response path.
- [ ] Handle Fastify response completion, client disconnect and Node writable backpressure.
- [ ] Ensure CSP nonce applies to all required scripts and styles; test actual emitted HTML.
- [ ] Use request-scoped caches to prevent cross-user data leakage.
- [ ] Set correct status codes before headers are committed; define late-stream error policy.
- [ ] Add compression/proxy buffering tests because intermediaries can defeat streaming.
- [ ] Add structured telemetry and browser RUM.
- [ ] Add accessibility checks for loading states and error fallbacks.
- [ ] Pin dependencies and run CI on supported Node versions.

## Repository layout

```text
src/
  client/       React app, hydration entry, boundaries and styles
  server/       Fastify server, data providers and SSR entry
  shared/       Shared serializable types
 tests/
  unit/         Data and route-mode tests
  e2e/          Browser-level hydration and error tests
```

## Known POC limitations

This initial scaffold intentionally exposes the lifecycle rather than hiding it behind a framework. It is not yet a robust production streaming server: the server response assembly and development middleware path need an end-to-end pass, and the demo currently fetches data before invoking React rendering. The advanced labs describe the next implementation steps. Run the full validation commands before relying on it.
