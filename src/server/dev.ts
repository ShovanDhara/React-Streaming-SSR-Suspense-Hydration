import Fastify from 'fastify';
import { createServer as createViteServer } from 'vite';
import { randomUUID } from 'node:crypto';
import { getProduct, getReviews, getRecommendations } from './data';
import type { InitialData } from '../shared/types';

const app = Fastify({ logger: true });
const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'custom' });
app.use(vite.middlewares);

app.get('/health', async () => ({ status: 'ok' }));
app.get('/*', async (request, reply) => {
  const id = randomUUID();
  try {
    const [product, reviews, recommendations] = await Promise.all([getProduct(), getReviews(), getRecommendations()]);
    const data: InitialData = { product, reviews, recommendations, requestId: id, serverRenderedAt: new Date().toISOString() };
    const template = await vite.transformIndexHtml(request.url, (await import('node:fs/promises')).readFile ? await (await import('node:fs/promises')).readFile('index.html', 'utf8') : '');
    const { render } = await vite.ssrLoadModule('/src/server/entry-server.tsx');
    reply.header('Content-Type', 'text/html; charset=utf-8').header('Cache-Control', 'private, no-store');
    const { pipe } = render(request.url, data);
    let didWriteRoot = false;
    const prefix = template.split('<div id="root"><!--ssr-outlet--></div>')[0] + '<div id="root">';
    reply.raw.write(prefix);
    didWriteRoot = true;
    pipe(reply.raw);
    reply.raw.on('finish', () => app.log.info({ id, didWriteRoot }, 'Development SSR completed'));
  } catch (error) {
    request.log.error(error);
    reply.code(500).send(vite.ssrFixStacktrace(error as Error).message);
  }
});

await app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' });
