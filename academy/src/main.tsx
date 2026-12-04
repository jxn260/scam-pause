import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { registerSW } from 'virtual:pwa-register';

// Offline support for the stand-alone install. Skipped inside the claude.ai viewer, which doesn't allow service workers.
if ('serviceWorker' in navigator && !(window as { claude?: unknown }).claude) {
  try {
    registerSW({ immediate: true });
  } catch {
    /* not available here */
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
