/**
 * The devices an antidetect space can say it is. Each is a whole machine (its card, cores and memory go together), and the
 * browser is always the one running: another version, or another engine, is given away by what the engine can do.
 *
 * The best device is one of this computer's own system: its fonts, voices, screen and WebGPU are then real and agree
 * with it. Another system's can't have those, which is why Settings says so where one is chosen.
 */

/** A browser brand, as Client Hints lists it. */
export interface Brand {
  brand: string;
  version: string;
}

export const SYSTEMS = ['mac', 'windows', 'linux'] as const;
export type SystemId = (typeof SYSTEMS)[number];

export const SYSTEM_NAMES: Record<SystemId, string> = { mac: 'macOS', windows: 'Windows', linux: 'Linux' };

/** This computer, as main reads it (antidetect/service.ts). */
export interface Host {
  system: SystemId;
  /** The system's version, as Client Hints gives it: "26.7.1". */
  version: string;
  /** Apple's own chips: the only Macs whose card can be said to be another Mac's. */
  appleSilicon: boolean;
  screen: { width: number; height: number };
  /** What this browser's pages say they read, in order. */
  languages: string[];
}

/** A machine: its card as WebGL names it, and the cores and memory (GB, as the browser rounds it) it's sold with. */
export interface Machine {
  name: string;
  vendor: string;
  renderer: string;
  cores: number[];
  memory: number[];
  /** Only for these laptop screens (points); any other size is a monitor, which any machine can have. */
  screens?: string[];
}

const apple = (chip: string, cores: number[], memory: number[], screens: string[]): Machine => ({
  name: `Apple ${chip}`,
  vendor: 'Google Inc. (Apple)',
  renderer: `ANGLE (Apple, ANGLE Metal Renderer: Apple ${chip}, Unspecified Version)`,
  cores,
  memory,
  screens,
});
const AIR = ['1440x900', '1470x956', '1710x1112'];
const PRO_14 = ['1512x982'];
const PRO_16 = ['1728x1117'];

const direct3d = (name: string, vendor: string, id: string, cores: number[], memory: number[]): Machine => ({
  name,
  vendor: `Google Inc. (${vendor})`,
  renderer: `ANGLE (${vendor}, ${name} (${id}) Direct3D11 vs_5_0 ps_5_0, D3D11)`,
  cores,
  memory,
});

export const MACHINES: Record<SystemId, Machine[]> = {
  mac: [
    apple('M1', [8], [8, 16], [AIR[0]!]),
    apple('M2', [8], [8, 16], AIR),
    apple('M3', [8], [8, 16], [...AIR, ...PRO_14]),
    apple('M4', [10], [16, 32], [...AIR, ...PRO_14]),
    apple('M1 Pro', [10], [16, 32], [...PRO_14, ...PRO_16]),
    apple('M1 Max', [10], [32], [...PRO_14, ...PRO_16]),
    apple('M2 Pro', [12], [16, 32], [...PRO_14, ...PRO_16]),
    apple('M2 Max', [12], [32], [...PRO_14, ...PRO_16]),
    apple('M3 Pro', [12], [16, 32], [...PRO_14, ...PRO_16]),
    apple('M3 Max', [16], [32], [...PRO_14, ...PRO_16]),
    apple('M4 Pro', [14], [32], [...PRO_14, ...PRO_16]),
    apple('M4 Max', [16], [32], [...PRO_14, ...PRO_16]),
  ],
  windows: [
    direct3d('NVIDIA GeForce RTX 3060', 'NVIDIA', '0x00002504', [12, 16], [16, 32]),
    direct3d('NVIDIA GeForce RTX 3070', 'NVIDIA', '0x00002484', [16], [16, 32]),
    direct3d('NVIDIA GeForce RTX 4060', 'NVIDIA', '0x00002882', [12, 16, 20], [16, 32]),
    direct3d('NVIDIA GeForce GTX 1660 SUPER', 'NVIDIA', '0x000021C4', [12], [16]),
    direct3d('Intel(R) Iris(R) Xe Graphics', 'Intel', '0x00009A49', [8], [8, 16]),
    direct3d('Intel(R) UHD Graphics 630', 'Intel', '0x00003E92', [8, 12], [8, 16]),
    direct3d('AMD Radeon RX 6600', 'AMD', '0x000073FF', [12, 16], [16, 32]),
  ],
  linux: [
    { name: 'Intel UHD Graphics 630', vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 630 (CFL GT2), OpenGL 4.6)', cores: [8, 12], memory: [8, 16] },
    { name: 'AMD Radeon RX 6600', vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 6600 (radeonsi, navi23, LLVM 17.0.6, DRM 3.57), OpenGL 4.6)', cores: [12, 16], memory: [16, 32] },
  ],
};

/** The machines of a system that can have this screen: all of them, where it's no laptop's. */
export function machinesFor(system: SystemId, screen: { width: number; height: number }): Machine[] {
  const all = MACHINES[system];
  const size = `${screen.width}x${screen.height}`;
  const fit = all.filter((m) => m.screens?.includes(size));
  return fit.length > 0 ? fit : all;
}

/** What a system says of itself in the agent and in Client Hints. Chrome's agent never says the real version. */
export const SYSTEM_AGENTS: Record<SystemId, { platform: string; agent: string; hint: string; version: string; architecture: string }> = {
  mac: { platform: 'MacIntel', agent: 'Macintosh; Intel Mac OS X 10_15_7', hint: 'macOS', version: '15.6.1', architecture: 'arm' },
  windows: { platform: 'Win32', agent: 'Windows NT 10.0; Win64; x64', hint: 'Windows', version: '19.0.0', architecture: 'x86' },
  linux: { platform: 'Linux x86_64', agent: 'X11; Linux x86_64', hint: 'Linux', version: '', architecture: 'x86' },
};

/** Screens offered in Settings (points), and what's taken for another system: the first the window surely fits in. */
export const SCREENS = [
  { width: 1920, height: 1080 },
  { width: 1920, height: 1200 },
  { width: 2048, height: 1152 },
  { width: 2560, height: 1440 },
  { width: 3840, height: 2160 },
] as const;

/** A pixel ratio is what the page is drawn with, so it's never changed: a screen has to hold the real one's window. */
export function screenHolding(real: { width: number; height: number }): { width: number; height: number } {
  const found = SCREENS.find((s) => s.width >= real.width && s.height >= real.height);
  return found ? { ...found } : { ...real };
}

const GREASE_CHARS = [' ', '(', ':', '-', '.', '/', ')', ';', '=', '?', '_'];
const GREASE_VERSIONS = ['8', '99', '24'];
const ORDERS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
] as const;

/**
 * Google Chrome's brands for a version, as Chromium makes them (GenerateBrandVersionList): the made-up brand's name and
 * number, and the order of the three, all follow from the major version. Any other list is a tell. The one the running
 * engine gives of itself (156: `Not:A-Brand` 8, then `Chromium`) comes out of the same rule.
 */
export function chromeBrands(chromeVersion: string, full = false): Brand[] {
  const major = Number(chromeVersion.split('.')[0]);
  const version = full ? chromeVersion : String(major);
  const grease = GREASE_VERSIONS[major % 3]!;
  const brands: Brand[] = [
    { brand: `Not${GREASE_CHARS[major % 11]!}A${GREASE_CHARS[(major + 1) % 11]!}Brand`, version: full ? `${grease}.0.0.0` : grease },
    { brand: 'Chromium', version },
    { brand: 'Google Chrome', version },
  ];
  const out: Brand[] = [];
  ORDERS[major % 6]!.forEach((at, i) => (out[at] = brands[i]!));
  return out;
}
