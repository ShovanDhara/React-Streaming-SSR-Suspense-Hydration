import { hydrateRoot } from 'react-dom/client';
import { App, readMode } from './App';
import type { InitialData } from '../shared/types';
import './styles.css';

declare global { interface Window { __INITIAL_DATA__: InitialData } }

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

const startedAt = performance.now();
hydrateRoot(root, <App data={window.__INITIAL_DATA__} mode={readMode(window.location.search)} />, {
  onRecoverableError(error, info) {
    console.error('[recoverable-hydration-error]', error, info.componentStack);
    window.dispatchEvent(new CustomEvent('app:hydration-error', { detail: { message: error.message } }));
  },
});

window.addEventListener('app:hydrated', () => {
  performance.measure('hydration-duration', { start: startedAt, end: performance.now() });
});
