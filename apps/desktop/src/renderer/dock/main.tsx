import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../assets/fonts/fonts.css';
import '../shared/global.css';
import { live } from '../shared/live';
import { applySystem } from '../shared/system';
import { api } from './api';
import { Dock } from './Dock';

const info = await live(() => api.system.info(), (listener) => api.system.onChange(listener));
applySystem(info.get());
info.subscribe(() => applySystem(info.get()));
const bar = await live(() => api.extensions.state(), (listener) => api.extensions.onState(listener));
const edge = await live(() => api.dock.edge(), (listener) => api.dock.onEdge(listener));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Dock bar={bar} edge={edge} />
  </StrictMode>,
);
