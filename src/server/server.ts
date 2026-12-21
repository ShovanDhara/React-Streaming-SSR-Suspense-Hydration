import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { Transform } from 'node:stream';
import { getProduct, getReviews, getRecommendations } from './data';
import { render } from './entry-server';
import type { InitialData } from '../shared/types';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../');
const ROOT_MARKER = '<div id="root"><!--ssr-outlet--></div>';

async function startServer() {
  const app = Fastify({ logger: true, requestTimeout: 15_000 });

  if (process.env.NODE_ENV === 'production') {
    await app.register(fastifyStatic, {
      root: resolve(root, 'dist/client/assets'),
      prefix: '/assets/',
      immutable: true,
      maxAge: '1y',
    });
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
      const nonce = randomUUID().replaceAll('-', '');
      const html = template.replaceAll('<script ', `<script nonce="${nonce}" `);

      if (!html.includes(ROOT_MARKER)) {
        throw new Error(`SSR root marker not found in production HTML`);
      }

      const [head, suffix] = html.split(ROOT_MARKER);
      const state = JSON.stringify(data).replace(/</g, '\\u003c');
      const tail = `</div><script nonce="${nonce}">window.__INITIAL_DATA__=${state}</script>${suffix ?? ''}`;

      const stream = render(request.url, data, nonce, []);
      const timeout = setTimeout(() => stream.abort(), 10_000);
      reply.raw.on('finish', () => {
        finished = true;
        clearTimeout(timeout);
        app.log.info({ requestId, durationMs: Math.round(performance.now() - startedAt), didError }, 'SSR response completed');
      });
      reply.raw.on('close', () => { clearTimeout(timeout); if (!finished) stream.abort(); });

      reply.hijack();
      reply.raw.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Request-Id': requestId,
        'Content-Security-Policy': `default-src 'self'; script-src 'self' 'nonce-${nonce}'; object-src 'none'; base-uri 'self'`,
      });
      reply.raw.write(`${head}<div id="root">`);

      const htmlTail = new Transform({
        transform(chunk, _encoding, callback) {
          callback(null, chunk);
        },
        flush(callback) {
          this.push(tail);
          callback();
        },
      });
      htmlTail.pipe(reply.raw);
      stream.pipe(htmlTail);

      // React's onError is logged by entry-server. This flag is retained for extension to status policy.
      void didError;
    } catch (error) {
      request.log.error({ err: error, requestId }, 'SSR request failed');
      if (!reply.sent) reply.code(500).send('Internal server error');
    }
  });

  const port = Number(process.env.PORT ?? 3000);
  await app.listen({ port, host: '0.0.0.0' });
}

startServer().catch((error) => {
  console.error('Failed to start production server:', error);
  process.exit(1);
});
