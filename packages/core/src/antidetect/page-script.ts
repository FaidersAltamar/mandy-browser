import type { ResolvedIdentity } from './identity';

/**
 * The script main runs in a page's main world before its own scripts (CDP
 * `Page.addScriptToEvaluateOnNewDocument`), in each of its frames', and in its
 * workers as they start (`Runtime.evaluate`), so it asks what's there first. It overrides the JS a site reads
 * for its fingerprint — hardware, screen, WebGL, languages — and farbles
 * canvas, audio and text metrics with imperceptible, seed-stable noise. It
 * never throws: every override is wrapped, so a page keeps working.
 */
export function fingerprintScript(r: ResolvedIdentity): string {
  const cfg = JSON.stringify({
    seed: r.seedNum,
    ua: r.ua,
    metadata: r.metadata,
    platform: r.platform,
    languages: r.languages,
    hardwareConcurrency: r.hardwareConcurrency,
    deviceMemory: r.deviceMemory,
    screen: r.screen,
    webgl: r.webgl,
    foreign: r.foreign,
    keyboard: r.keyboard,
    canvas: r.canvas,
    audio: r.audio,
    fonts: r.fonts,
    rects: r.rects,
    media: r.media,
    webrtc: r.webrtc,
    ports: r.ports,
    dnt: r.dnt,
  });
  // Wrapped so it runs once, in the page's world, and never breaks the page.
  return `(() => { try {
  const C = ${cfg};
  // What's replaced is the browser's own function behind a proxy: its name, its length, its errors, and (asked for its
  // source) the browser's own text, so nothing about it says it was touched.
  const real = new WeakMap();
  const names = new Set();
  const fake = (fn, apply) => { const p = new Proxy(fn, { apply }); real.set(p, fn); names.add(fn.name); return p; };
  const over = (proto, name, apply) => { try { if (proto && typeof proto[name] === 'function') proto[name] = fake(proto[name], apply); } catch {} };
  // A value's getter: the browser's own runs first, so asked of the wrong object it fails as it would have.
  const def = (obj, prop, get) => { try { const d = Object.getOwnPropertyDescriptor(obj, prop); if (!d || !d.get) return; Object.defineProperty(obj, prop, { ...d, get: fake(d.get, (t, self, args) => { const was = Reflect.apply(t, self, args); return get(self, was); }) }); } catch {} };
  // Another frame's is behind a proxy this one doesn't know, which has no name in its text: it's given the one it has.
  over(Function.prototype, 'toString', (t, self, args) => { const text = Reflect.apply(t, real.get(self) ?? self, args); return text === 'function () { [native code] }' && names.has(self.name) ? 'function ' + self.name + '() { [native code] }' : text; });

  const worker = typeof WorkerNavigator !== 'undefined' && typeof Navigator === 'undefined';
  const N = worker ? WorkerNavigator.prototype : Navigator.prototype;
  // No page's debugger holds a shared worker as it starts, so one would show this computer: there are none. Taken out, not
  // refused, so a site that asks whether there are goes its other way.
  if (!worker) try { delete self.SharedWorker; } catch {}
  const langs = C.languages && Object.freeze(C.languages.slice());
  if (C.platform != null) def(N, 'platform', () => C.platform);
  if (langs) { def(N, 'languages', () => langs); def(N, 'language', () => langs[0]); }
  if (C.hardwareConcurrency != null) def(N, 'hardwareConcurrency', () => C.hardwareConcurrency);
  if (C.deviceMemory != null) def(N, 'deviceMemory', () => C.deviceMemory);
  // A page's agent and client hints are the browser's own (setUserAgentOverride); a service worker's aren't reached by it.
  if (worker && C.ua != null) {
    def(N, 'userAgent', () => C.ua); def(N, 'appVersion', () => C.ua.replace(/^Mozilla\\//, ''));
    if (C.metadata && self.NavigatorUAData) { const U = NavigatorUAData.prototype, M = C.metadata; const low = () => ({ brands: M.brands.map((b) => ({ ...b })), mobile: M.mobile, platform: M.platform });
      def(U, 'brands', () => low().brands); def(U, 'mobile', () => M.mobile); def(U, 'platform', () => M.platform); over(U, 'toJSON', () => low());
      over(U, 'getHighEntropyValues', (t, self, [hints]) => { const all = { architecture: M.architecture, bitness: M.bitness, formFactors: [M.mobile ? 'Mobile' : 'Desktop'], fullVersionList: M.fullVersionList.map((b) => ({ ...b })), model: M.model, platformVersion: M.platformVersion, uaFullVersion: M.fullVersion, wow64: M.wow64 };
        const out = low(); for (const h of hints) if (h in all) out[h] = all[h]; return Promise.resolve(out); }); }
  }

  // The voices installed are the system's own, by name: another system has none of them. None, as before they've loaded.
  if (C.foreign && typeof SpeechSynthesis !== 'undefined') over(SpeechSynthesis.prototype, 'getVoices', () => []);

  if (C.screen && typeof Screen !== 'undefined') {
    const sc = C.screen;
    def(Screen.prototype, 'width', () => sc.width); def(Screen.prototype, 'height', () => sc.height);
    def(Screen.prototype, 'availWidth', () => sc.width); def(Screen.prototype, 'availHeight', () => sc.height - sc.bar);
  }

  // The plain US keyboard, for the keys this one has: another layout names the country it's from.
  if (C.keyboard && self.KeyboardLayoutMap) {
    const M = KeyboardLayoutMap.prototype, US = { Backquote: '\`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', IntlBackslash: C.platform === 'MacIntel' ? '\u00a7' : '\\\\' };
    for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') US['Key' + c] = c.toLowerCase();
    for (const c of '0123456789') US['Digit' + c] = c;
    const keys = M.keys, own = (m) => [...keys.call(m)].filter((k) => k in US).map((k) => [k, US[k]]);
    over(M, 'get', (t, self, args) => { const was = Reflect.apply(t, self, args); return was === undefined ? was : US[args[0]]; });
    over(M, 'has', (t, self, args) => Reflect.apply(t, self, args) && args[0] in US);
    def(M, 'size', (m) => own(m).length);
    over(M, 'keys', (t, self, args) => { Reflect.apply(t, self, args); return new Map(own(self)).keys(); });
    over(M, 'values', (t, self, args) => { Reflect.apply(t, self, args); return new Map(own(self)).values(); });
    over(M, 'forEach', (t, self, [fn, that]) => { if (typeof fn !== 'function') return Reflect.apply(t, self, [fn, that]); own(self).forEach(([k, v]) => Reflect.apply(fn, that, [v, k, self])); });
    const entries = fake(M.entries, (t, self, args) => { Reflect.apply(t, self, args); return new Map(own(self)).entries(); });
    for (const k of ['entries', Symbol.iterator]) Object.defineProperty(M, k, { ...Object.getOwnPropertyDescriptor(M, k), value: entries });
  }

  if (C.webgl) {
    // Null stays null: without its extension asked for, the browser names no card.
    for (const K of [self.WebGLRenderingContext, self.WebGL2RenderingContext]) over(K && K.prototype, 'getParameter', (t, self, args) => { const was = Reflect.apply(t, self, args); return was == null ? was : args[0] === 37445 ? C.webgl.vendor : args[0] === 37446 ? C.webgl.renderer : was; });
    // WebGPU names this computer's maker, with limits another system's can't have: no adapter there, as where it isn't supported.
    // On its own system it's left alone: every machine of it says the same.
    if (C.foreign) over(self.GPU && GPU.prototype, 'requestAdapter', () => Promise.resolve(null));
  }

  // By place and seed alone, never a running generator: the same canvas or sound read twice says the same.
  const at = (n) => { let t = Math.imul((n + C.seed) ^ 0x9e3779b9, 0x85ebca6b); t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35); return (t ^ (t >>> 16)) >>> 0; };
  if (C.canvas) {
    const reads = [];
    // One step of one color in about one pixel of 32, and only where something's drawn: a clear pixel stays clear, and one
    // like those around it stays as it is, since a plain color read back changed would tell. "wide" is the same read, one
    // pixel more on each side, so a pixel says the same whatever part of the canvas is asked for.
    const farble = (img, x0, y0, wide) => { const a = img.data, w = img.width, W = w + 2, n = new Uint32Array(wide.data.buffer);
      const plain = (p) => { const q = (((p / w) | 0) + 1) * W + (p % w) + 1, me = n[q]; for (const o of [n[q - 1], n[q + 1], n[q - W], n[q + W]]) if (o !== me && o !== 0) return false; return true; };
      for (let i = 0, p = 0; i < a.length; i += 4, p++) { if (a[i + 3] !== 255) continue;
      const h = at(Math.imul(y0 + ((p / w) | 0), 65537) + x0 + (p % w)); if (h & 31 || plain(p)) continue; const c = i + ((h >>> 5) % 3); a[c] += a[c] === 255 || (a[c] > 0 && (h & 1024)) ? -1 : 1; } return img; };
    for (const K of [self.CanvasRenderingContext2D, self.OffscreenCanvasRenderingContext2D]) { if (!K) continue; reads.push([K, K.prototype.getImageData]);
      over(K.prototype, 'getImageData', (t, self, args) => { const img = Reflect.apply(t, self, args); try { const [x, y, w, h, how] = args, x0 = (w < 0 ? x + w : x) | 0, y0 = (h < 0 ? y + h : y) | 0; farble(img, x0, y0, t.call(self, x0 - 1, y0 - 1, img.width + 2, img.height + 2, how)); } catch {} return img; }); }
    // Saved from a copy: the page's own canvas is never drawn on. One that can't be read fails as it would have.
    const copy = (c) => { try { if (!c.width || !c.height) return c; const off = self.OffscreenCanvas && c instanceof OffscreenCanvas; const to = off ? new OffscreenCanvas(c.width, c.height) : document.createElement('canvas'); to.width = c.width; to.height = c.height; const x = to.getContext('2d'); x.drawImage(c, 0, 0);
      const read = reads.find(([K]) => x instanceof K)[1]; x.putImageData(farble(read.call(x, 0, 0, c.width, c.height), 0, 0, read.call(x, -1, -1, c.width + 2, c.height + 2)), 0, 0); return to; } catch { return c; } };
    const saved = (t, self, args) => Reflect.apply(t, copy(self), args);
    if (self.HTMLCanvasElement) { over(HTMLCanvasElement.prototype, 'toDataURL', saved); over(HTMLCanvasElement.prototype, 'toBlob', saved); }
    if (self.OffscreenCanvas) over(OffscreenCanvas.prototype, 'convertToBlob', saved);
  }
  if (C.audio) {
    // A sound's samples, once for each channel: far below what's heard.
    if (self.AudioBuffer) { const get = AudioBuffer.prototype.getChannelData, done = new WeakMap();
      const own = (b, ch) => { const d = get.call(b, ch); let seen = done.get(b); if (!seen) done.set(b, (seen = new Set())); if (!seen.has(ch)) { seen.add(ch); for (let i = 0; i < d.length; i += 7) d[i] *= 1 + (at(i) / 4294967296 - 0.5) * 1e-5; } return d; };
      over(AudioBuffer.prototype, 'getChannelData', (t, self, args) => { try { own(self, args[0]); } catch {} return Reflect.apply(t, self, args); });
      over(AudioBuffer.prototype, 'copyFromChannel', (t, self, args) => { try { own(self, args[1]); } catch {} return Reflect.apply(t, self, args); }); }
    if (self.AnalyserNode) over(AnalyserNode.prototype, 'getFloatFrequencyData', (t, self, args) => { Reflect.apply(t, self, args); const a = args[0]; for (let i = 0; i < a.length; i += 50) a[i] += (at(i) / 4294967296 - 0.5) * 1e-4; });
  }

  if (C.fonts && self.TextMetrics) {
    // Font enumeration measures text width; an imperceptible, text-stable sub-pixel jitter defeats it without moving layout.
    const shift = new WeakMap();
    def(TextMetrics.prototype, 'width', (m, was) => was + (shift.get(m) ?? 0));
    for (const K of [self.CanvasRenderingContext2D, self.OffscreenCanvasRenderingContext2D]) over(K && K.prototype, 'measureText', (t, self, args) => { const m = Reflect.apply(t, self, args);
      let hs = C.seed >>> 0; const str = String(args[0]) + (self.font || ''); for (let i = 0; i < str.length; i++) hs = Math.imul(hs ^ str.charCodeAt(i), 0x01000193) >>> 0; shift.set(m, (hs / 4294967296 - 0.5) * 0.0002); return m; });
  }

  if (C.rects) {
    // Far below what's seen, and by the size itself: the same box says the same each time.
    const nudge = (b) => { try { for (const k of ['x', 'y', 'width', 'height']) if (b[k] % 1 || k === 'width' || k === 'height') { if (b[k]) b[k] += (at(Math.round(b[k] * 64)) / 4294967296 - 0.5) * 2e-4; } } catch {} return b; };
    for (const K of [self.Element, self.Range]) { if (!K) continue;
      over(K.prototype, 'getBoundingClientRect', (t, self, args) => nudge(Reflect.apply(t, self, args)));
      over(K.prototype, 'getClientRects', (t, self, args) => { const all = Reflect.apply(t, self, args); for (const b of all) nudge(b); return all; }); }
  }

  if (C.dnt) def(N, 'doNotTrack', () => '1');
  if (!C.webrtc && !worker) for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'RTCSessionDescription', 'RTCIceCandidate']) try { delete self[k]; } catch {}

  if (C.media && self.MediaDevices && self.MediaDeviceInfo) {
    // With no permission a site is told what kinds there are, with no name: those the profile says. With it, the ones it's to use.
    const kinds = [['audioinput', C.media.microphones], ['videoinput', C.media.cameras], ['audiooutput', C.media.speakers]], blank = new WeakMap(), D = MediaDeviceInfo.prototype;
    for (const k of ['deviceId', 'kind', 'label', 'groupId']) try { const d = Object.getOwnPropertyDescriptor(D, k); Object.defineProperty(D, k, { ...d, get: fake(d.get, (t, self, args) => { const b = blank.get(self); return b ? (k === 'kind' ? b : '') : Reflect.apply(t, self, args); }) }); } catch {}
    over(D, 'toJSON', (t, self, args) => { const b = blank.get(self); return b ? { deviceId: '', kind: b, label: '', groupId: '' } : Reflect.apply(t, self, args); });
    over(MediaDevices.prototype, 'enumerateDevices', (t, self, args) => Reflect.apply(t, self, args).then((list) => { if (list.some((d) => d.label || d.deviceId)) return list;
      return kinds.filter(([, n]) => n > 0).map(([kind]) => { const d = Object.create(kind !== 'audiooutput' && globalThis.InputDeviceInfo ? InputDeviceInfo.prototype : D); blank.set(d, kind); return d; }); }));
  }

  // A socket to this computer from a site that isn't on it (the rest is kept back by main): it goes to a port that never answers.
  if ((C.ports === null || C.ports.length > 0) && self.WebSocket) {
    const own = (h) => /^(localhost|.*\\.localhost|127(\\.\\d+){3}|0\\.0\\.0\\.0|\\[::1?\\])$/.test(h), asked = new WeakMap(), W = WebSocket;
    const kept = (url) => { try { const u = new URL(url, location.href); return !own(location.hostname) && own(u.hostname) && (C.ports === null || C.ports.includes(Number(u.port) || (/s:$/.test(u.protocol) ? 443 : 80))) ? u : null; } catch { return null; } };
    const P = new Proxy(W, { construct: (t, args, to) => { const u = args.length ? kept(args[0]) : null; if (!u) return Reflect.construct(t, args, to); const said = u.href.replace(/^http/, 'ws'); const s = Reflect.construct(t, [said.replace(u.host, '127.0.0.1:1'), ...args.slice(1)], to); asked.set(s, said); return s; } });
    real.set(P, W); names.add('WebSocket'); def(W.prototype, 'url', (s, was) => asked.get(s) ?? was);
    try { Object.defineProperty(W.prototype, 'constructor', { ...Object.getOwnPropertyDescriptor(W.prototype, 'constructor'), value: P }); Object.defineProperty(self, 'WebSocket', { ...Object.getOwnPropertyDescriptor(self, 'WebSocket'), value: P }); } catch {}
  }
} catch {} })();`;
}
