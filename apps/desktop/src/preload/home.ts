/**
 * Mandy's home page's preload (chord://home): Inicio's sites and box, the agents' activity, scheduled tasks, and the
 * extension store. It sees its chord's look. Nothing else.
 */
import type { HomeApi } from '@chord/ipc';
import { contextBridge } from 'electron';
import { invoke, subscribe, systemApi } from './bridge';

const api: HomeApi = {
  system: systemApi,
  home: {
    snapshot: () => invoke('home:snapshot'),
    onSnapshot: (listener) => subscribe('home:snapshot', listener),
    sites: () => invoke('home:sites'),
    go: (text) => invoke('home:go', { text }),
    ask: (text) => invoke('home:ask', { text }),
    importData: () => invoke('home:importData'),
  },
  activity: {
    list: (query, status, limit) => invoke('activity:list', { query, status, limit }),
    get: (id) => invoke('activity:get', { id }),
    shot: (id, n) => invoke('activity:shot', { id, n }),
    onChange: (listener) => subscribe('activity:changed', () => listener()),
    watch: (id) => invoke('activity:watch', { id }),
    stop: (id) => invoke('activity:stop', { id }),
    remove: (id) => invoke('activity:remove', { id }),
    clear: () => invoke('activity:clear'),
  },
  schedules: {
    view: () => invoke('schedules:view'),
    onChange: (listener) => subscribe('schedules:changed', () => listener()),
    save: (task) => invoke('schedules:save', task),
    remove: (id) => invoke('schedules:remove', { id }),
    run: (id) => invoke('schedules:run', { id }),
    seen: (id) => invoke('schedules:seen', { id }),
    dismiss: (id) => invoke('schedules:dismiss', { id }),
  },
  store: {
    list: (query, category) => invoke('store:list', { query, category }),
    front: () => invoke('store:front'),
    detail: (id) => invoke('store:detail', { id }),
    installed: () => invoke('store:installed'),
    install: (id) => invoke('store:install', { id }),
    installLocal: (kind) => invoke('store:installLocal', { kind }),
    remove: (id) => invoke('store:remove', { id }),
    options: (id) => invoke('store:options', { id }),
    openOriginal: (id) => invoke('store:openOriginal', { id }),
    onChange: (listener) => subscribe('store:changed', () => listener()),
  },
};

contextBridge.exposeInMainWorld('chord', Object.freeze(api));
