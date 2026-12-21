import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react()],

  ssr: {
    target: 'node',
  },

  build: {
    outDir: isSsrBuild ? 'dist/server' : 'dist/client',
    manifest: !isSsrBuild,
    target: isSsrBuild ? 'node22' : 'modules',
    copyPublicDir: !isSsrBuild,
    rollupOptions: {
      input: isSsrBuild ? 'src/server/server.ts' : 'index.html',
    },
  },

  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
  },
}));
