import { renderToPipeableStream } from 'react-dom/server';
import { App, readMode } from '../client/App';
import type { InitialData } from '../shared/types';

export function render(
  url: string,
  data: InitialData,
  nonce?: string,
  bootstrapModules: string[] = ['/src/client/entry-client.tsx'],
) {
  return renderToPipeableStream(
    <App data={data} mode={readMode(new URL(url, 'http://localhost').search)} />,
    {
      bootstrapModules,
      nonce,
      onError(error) { console.error('[ssr-render-error]', error); },
    },
  );
}
