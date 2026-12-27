import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../assets/fonts/fonts.css';
import '../shared/global.css';
import { live } from '../shared/live';
import { applySystem } from '../shared/system';
import { api } from './api';
import { HomePage } from './Home';

const info = await live(
  () => api.system.info(),
  (listener) => api.system.onChange(listener),
);
applySystem(info.get());
info.subscribe(() => applySystem(info.get()));
const snapshot = await live(
  () => api.home.snapshot(),
  (listener) => api.home.onSnapshot(listener),
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HomePage info={info} snapshot={snapshot} />
  </StrictMode>,
);
