import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Silently register service worker for complete offline capability
registerSW({
  immediate: true,
  onRegisterError() {
    // Graceful no-op in restricted iframe contexts
  },
});

createRoot(document.getElementById('root')!).render(<App />);
