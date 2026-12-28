import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Pages } from '../antidetect/Pages';
import '../assets/fonts/fonts.css';
import { api } from '../settings/api';
import '../shared/global.css';
import { live } from '../shared/live';
import { applySystem } from '../shared/system';

const info = await live(
  () => api.system.info(),
  (listener) => api.system.onChange(listener),
);
applySystem(info.get());
info.subscribe(() => applySystem(info.get()));
const [snapshot, shown, about] = await Promise.all([
  live(
    () => api.settings.snapshot(),
    (listener) => api.settings.onChange(listener),
  ),
  live(
    () => api.antidetect.shown(),
    (listener) => api.antidetect.onShown(listener),
  ),
  api.settings.about(),
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Pages info={info} snapshot={snapshot} shown={shown} about={about} />
  </StrictMode>,
);
