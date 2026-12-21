
import Fastify from 'fastify';
import { createServer as createViteServer } from 'vite';
import middie from '@fastify/middie';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import {
  getProduct,
  getReviews,
  getRecommendations,
} from './data';

import type { InitialData } from '../shared/types';

async function startDevServer() {
  const app = Fastify({
    logger: true,
  });

  // 1. Create Vite in middleware mode
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
    },
    appType: 'custom',
  });

  // 2. Register Connect middleware support
  await app.register(middie);

  // 3. Attach Vite middleware AFTER registering middie
  app.use(vite.middlewares);

  // 4. Health check
  app.get('/health', async () => ({
    status: 'ok',
  }));

  // 5. SSR route
  app.get('/*', async (request, reply) => {
    const id = randomUUID();

    try {
      const [product, reviews, recommendations] =
        await Promise.all([
          getProduct(),
          getReviews(),
          getRecommendations(),
        ]);

      const data: InitialData = {
        product,
        reviews,
        recommendations,
        requestId: id,
        serverRenderedAt: new Date().toISOString(),
      };

      const template = await readFile('index.html', 'utf8');

      const transformedTemplate = await vite.transformIndexHtml(
        request.url,
        template,
      );

      const { render } = await vite.ssrLoadModule(
        '/src/server/entry-server.tsx',
      );

      const marker = '<!--ssr-outlet-->';

      if (!transformedTemplate.includes(marker)) {
        throw new Error(
          `SSR outlet marker "${marker}" not found in index.html`,
        );
      }

      const [head, tail] = transformedTemplate.split(marker);

      reply
        .header('Content-Type', 'text/html; charset=utf-8')
        .header('Cache-Control', 'private, no-store');

      // We are taking ownership of the raw Node response.
      reply.hijack();

      reply.raw.write(head);

      const { pipe } = render(request.url, data);

      pipe(reply.raw);

      reply.raw.on('finish', () => {
        app.log.info(
          { requestId: id },
          'Development SSR completed',
        );

        // Note: append the remaining HTML only if your render()
        // implementation does not already write the document suffix.
        // See the streaming integration notes below.
      });

    } catch (error) {
      request.log.error({ error, requestId: id }, 'SSR failed');

      if (!reply.sent) {
        reply.code(500).send(
          vite.ssrFixStacktrace(error as Error).message,
        );
      }
    }
  });

  // 6. Start server
  await app.listen({
    port: Number(process.env.PORT ?? 3000),
    host: '0.0.0.0',
  });
}

startDevServer().catch((error) => {
  console.error('Failed to start development server:', error);
  process.exit(1);
});
