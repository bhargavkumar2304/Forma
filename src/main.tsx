// First, so that component styles can override the shared type classes.
import './styles/base.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initNative, isNative } from './native';
import { startHealth } from './state/health';
import { startReminders } from './state/reminders';
import { keepFieldVisible } from './ui/keyboard';

initNative();
startReminders();
startHealth();
keepFieldVisible();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// The installed app ships its files inside the package; only the browser version needs the offline cache.
if (import.meta.env.PROD && !isNative && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* Offline support is a bonus; the app works without it. */
    });
  });
}
