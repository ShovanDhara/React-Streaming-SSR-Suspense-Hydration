import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { getProduct, getReviews, getRecommendations } from './data';
import type { InitialData } from '../shared/types';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../');
const app = Fastify({ logger: true, requestTimeout: 15_000 });

if (process.env.NODE_ENV === 'production') {
  await app.register(fastifyStatic, { root: resolve(root, 'dist/client'), prefix: '/' });
}

app.get('/health', async () => ({ status: 'ok' }));

app.get('/*', async (request, reply) => {
  const startedAt = performance.now();
  const requestId = randomUUID();
  const abortController = new AbortController();
  let didError = false;
  let finished = false;

  request.raw.on('close', () => {
    if (!reply.raw.writableEnded) abortController.abort(new Error('Client disconnected'));
  });

  try {
    // Independent requests start together: no product -> reviews waterfall.
    const [product, reviews, recommendations] = await Promise.all([
      getProduct(), getReviews(), getRecommendations(),
    ]);
    if (abortController.signal.aborted) return;

    const data: InitialData = {
      product, reviews, recommendations, requestId,
      serverRenderedAt: new Date().toISOString(),
    };
    const template = await readFile(resolve(root, 'dist/client/index.html'), 'utf8');
    const { render } = await import('./entry-server.js');
    const nonce = randomUUID().replaceAll('-', '');
    const html = template.replace('<!--ssr-outlet-->', '<!--ssr-outlet-->');
    reply.header('Content-Type', 'text/html; charset=utf-8');
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Request-Id', requestId);
    reply.header('Content-Security-Policy', `default-src 'self'; script-src 'self' 'nonce-${nonce}'; object-src 'none'; base-uri 'self'`);
    reply.raw.write(html.split('<div id="root"><!--ssr-outlet--></div>')[0] + '<div id="root">');

    const stream = render(request.url, data, nonce);
    const timeout = setTimeout(() => stream.abort(), 10_000);
    reply.raw.on('finish', () => { finished = true; clearTimeout(timeout); });
    reply.raw.on('close', () => { clearTimeout(timeout); if (!finished) stream.abort(); });
    stream.pipe({
      write(chunk: string | Uint8Array) { return reply.raw.write(chunk); },
      end() {
        const state = JSON.stringify(data).replace(/</g, '\\u003c');
        reply.raw.write(`</div><script nonce="${nonce}">window.__INITIAL_DATA__=${state}</script>`);
        const suffix = html.split('<div id="root"><!--ssr-outlet--></div>')[1] ?? '';
        reply.raw.end(suffix);
        app.log.info({ requestId, durationMs: Math.round(performance.now() - startedAt), didError }, 'SSR response completed');
      },
    } as NodeJS.WritableStream);
    // React's onError is logged by entry-server. This flag is retained for extension to status policy.
    void didError;
  } catch (error) {
    request.log.error({ err: error, requestId }, 'SSR request failed');
    if (!reply.sent) reply.code(500).send('Internal server error');
  }
});

const port = Number(process.env.PORT ?? 3000);
await app.listen({ port, host: '0.0.0.0' });
