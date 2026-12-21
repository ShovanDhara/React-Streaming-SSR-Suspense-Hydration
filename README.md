# React Streaming SSR Playground

A React 19 + TypeScript learning POC for streaming server rendering, Suspense boundaries, hydration, error recovery and performance instrumentation. It uses Fastify on Node.js and Vite for development/build tooling.

> Learning POC, not a production-ready framework. The server intentionally keeps the implementation visible. Before production use, complete the hardening checklist below and validate the exact runtime behaviour under your deployment proxy/CDN.

## Requirements

- Node.js 22 LTS recommended (the Docker image uses Node.js 24)
- npm 10+
- Docker, for local container runs and image publishing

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

## Production build

`npm run build` creates two outputs:

1. Client build: Vite writes hashed JavaScript/CSS and `index.html` to `dist/client`.
2. Server build: Vite SSR-bundles the Fastify production entry `src/server/server.ts` to `dist/server/server.js`. That file imports the React SSR renderer in `src/server/entry-server.tsx`.

```bash
npm run build
find dist -maxdepth 3 -type f
npm start
```

Expected layout:

```text
dist/
├── client/
│   ├── index.html
│   ├── assets/
│   └── .vite/
│       └── manifest.json
└── server/
    ├── server.js
    └── assets/
```

`npm start` runs `NODE_ENV=production node dist/server/server.js`. In production the Fastify server:

- Serves only `/assets/*` from `dist/client/assets`, with `Cache-Control: public, max-age=31536000, immutable`
- Handles HTML through the SSR catch-all route, with `Cache-Control: private, no-store`
- Exposes `GET /health` for load balancer and container health checks

If a later build emits a different server entry filename, update the `start` script and Docker `CMD` to match the actual output.

## Docker

Docker is the deployment unit for ECS. The image is a multi-stage build: the builder installs all dependencies and runs `npm run build`; the production stage installs runtime dependencies only and copies `dist`.

```bash
docker build -t react-ssr-playground .
docker run --rm -p 3000:3000 react-ssr-playground
```

Open http://localhost:3000. Confirm `GET /health` returns `{"status":"ok"}` and that the document hydrates.

`.dockerignore` excludes `node_modules`, `dist`, git metadata, env files, and test artifacts so the image build stays reproducible from `package-lock.json`.

## AWS deployment

Recommended hosting for this POC: Amazon ECS Fargate behind an Application Load Balancer, with CloudFront in front for TLS and static asset caching. Kubernetes is unnecessary here.

```text
Browser
  → CloudFront (TLS, CDN)
      /assets/*  → cached static files
      /health and HTML routes → dynamic origin
  → Application Load Balancer
  → ECS Fargate task running the Fastify SSR container
```

Request flow:

1. The browser requests a page.
2. CloudFront forwards dynamic requests to the ALB.
3. The ALB forwards the request to a healthy Fastify task.
4. Fastify loads data and starts React SSR with `renderToPipeableStream`.
5. The browser receives HTML, then downloads JavaScript and hydrates.
6. Hashed JavaScript and CSS are served as cacheable `/assets/*` responses.

Deploy in this order: get the container working through the ALB first, then add CloudFront. That separates infrastructure issues from React streaming issues.

### 1. Create an ECR repository

```bash
aws ecr create-repository \
  --repository-name react-ssr-playground \
  --region ap-south-1
```

### 2. Build and push the image

Replace the account ID with your AWS account ID.

```bash
AWS_ACCOUNT_ID=YOUR_ACCOUNT_ID
AWS_REGION=ap-south-1
REPOSITORY=react-ssr-playground

aws ecr get-login-password --region $AWS_REGION | \
  docker login --username AWS --password-stdin \
  $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com

docker build -t $REPOSITORY .
docker tag $REPOSITORY:latest \
  $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/$REPOSITORY:latest
docker push \
  $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/$REPOSITORY:latest
```

Prefer an immutable tag such as a git SHA for real deployments so a rollback can restore both the server image and the matching hashed assets.

### 3. Create an ECS Fargate task definition

| Setting | Value |
| --- | --- |
| Launch type | Fargate |
| CPU | 0.5 vCPU |
| Memory | 1 GB |
| Container port | 3000 |
| Protocol | HTTP |
| Environment | `NODE_ENV=production`, `PORT=3000` |
| Health check | `/health` |

Use an execution role that can pull from ECR and write logs to CloudWatch.

### 4. Create an Application Load Balancer

- Public ALB in your VPC
- HTTPS listener on port 443 with an ACM certificate
- Target group using IP targets on port 3000
- Health check path `/health`
- Task security group allowing port 3000 only from the ALB security group

Run tasks in private subnets where possible.

### 5. Create the ECS service

Attach the service to the task definition and ALB target group. One task is enough for the first POC. For higher availability, run two tasks across separate Availability Zones.

After the service is healthy, open the ALB DNS name and verify SSR, hydration, `/health`, and `/assets/*`.

### 6. Add CloudFront

Use two cache behaviours:

| Path | Origin | Cache policy |
| --- | --- | --- |
| `/assets/*` | ALB initially | Long-lived, immutable |
| `/*` | ALB | Disabled for dynamic HTML |

Keep HTML responses at `Cache-Control: private, no-store`. Hashed assets can use `Cache-Control: public, max-age=31536000, immutable`.

A later production step is to upload `dist/client/assets` to S3 and give CloudFront separate origins: S3 for static files, ALB for Fastify SSR.

Test progressive delivery through CloudFront, not only on localhost. CDN buffering, compression, and cache settings can hide streaming behaviour.

### Verify streaming after deploy

```bash
curl -N -D - https://your-domain.com/
```

`-N` disables curl output buffering so you can watch HTML arrive over time. In Chrome DevTools, inspect the document request, confirm JavaScript loads, and check that hydration completes. Measure at least TTFB, FCP, LCP, hydration completion, and the gap between the initial shell and later content.

### Hosting choices and cost

| AWS service | Best use |
| --- | --- |
| EC2 | Cheapest way to learn basic deployment; you manage the server |
| ECS Fargate | Managed container hosting; recommended for this POC |
| AWS App Runner | Simpler managed web-service deployment |
| EKS | Unnecessary operational complexity for this POC |
| S3 + CloudFront | Static asset hosting and CDN |

An ALB and an always-running Fargate service have baseline costs even with no traffic. Check the AWS Pricing Calculator before leaving resources running.

### Deployment roadmap

- [ ] Production build and local Docker verification
- [ ] ECR image publishing
- [ ] ECS Fargate + ALB
- [ ] CloudFront integration
- [ ] Streaming and hydration validation through the CDN
- [ ] CI/CD pipeline
- [ ] Observability and scaling

Do not stop at making the app reachable. Confirm that streaming SSR stays progressive under real network conditions, that concurrent requests do not leak data, and that a rollback does not break hashed asset references.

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
Dockerfile      Multi-stage production image for ECS
.dockerignore   Files excluded from the Docker build context
```

## Known POC limitations

This initial scaffold intentionally exposes the lifecycle rather than hiding it behind a framework. It is not yet a robust production streaming server: the server response assembly and development middleware path need an end-to-end pass, and the demo currently fetches data before invoking React rendering. The advanced labs describe the next implementation steps. Run the full validation commands before relying on it.
