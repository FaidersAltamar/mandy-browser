/**
 * The floating extensions panel over the pages: the window's extension
 * buttons and where the panel sits. It sees no tabs, history or settings.
 */
import type { DockApi } from '@chord/ipc';
import { contextBridge } from 'electron';
import { invoke, subscribe, systemApi } from './bridge';

const api: DockApi = {
  system: systemApi,
  extensions: {
    state: () => invoke('extensions:state'),
    onState: (listener) => subscribe('extensions:state', listener),
    activate: (id, anchor) => invoke('extension:activate', { id, anchor }),
    menu: (id, at) => invoke('extension:menu', { id, x: at.x, y: at.y }),
    list: (anchor) => invoke('dock:list', anchor),
  },
  dock: {
    size: (size) => invoke('dock:size', size),
    drag: (phase) => invoke('dock:drag', { phase }),
    edge: () => invoke('dock:edge'),
    onEdge: (listener) => subscribe('dock:edge', listener),
    store: () => invoke('dock:store'),
  },
};

contextBridge.exposeInMainWorld('chord', Object.freeze(api));
