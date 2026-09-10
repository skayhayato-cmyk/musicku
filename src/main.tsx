import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

// Register PWA Service Worker with auto-update
registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log('New nexamusic version available. Updating...');
  },
  onOfflineReady() {
    console.log('nexamusic is ready for offline playback.');
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

