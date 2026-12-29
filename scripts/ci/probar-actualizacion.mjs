// Abre una copia vieja de Mandy, espera a que encuentre y descargue la última versión publicada, pulsa «Reiniciar para
// actualizar» y comprueba que la copia instalada ya es la nueva y que volvió a abrirse (mandy-descargas, probar-actualizacion.yml).
//
//   node scripts/ci/probar-actualizacion.mjs <ejecutable> <versión esperada>
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [executable, wanted] = process.argv.slice(2);
if (!executable || !wanted) {
  console.error('Uso: probar-actualizacion.mjs <ejecutable> <versión esperada>');
  process.exit(2);
}
const SHELL = 'chord://shell/';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const args = [`--user-data-dir=${mkdtempSync(join(tmpdir(), 'mandy-update-'))}`, '--remote-debugging-port=0', '--no-first-run'];
if (process.platform === 'darwin') args.push('--use-mock-keychain');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(executable, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
let gone = false;
for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => (output += chunk));
child.once('exit', () => (gone = true));

const fail = (problem) => {
  console.log(`::error::${problem}\n${output.slice(-4000)}`);
  process.exit(1);
};
/** Hasta que `ask` conteste algo, o se acabe el tiempo. */
async function until(what, seconds, ask) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const answer = await ask();
    if (answer) return answer;
    await sleep(1000);
  }
  return fail(`No pasó en ${seconds} s: ${what}`);
}

async function evaluate(expression) {
  const port = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(output)?.[1];
  if (!port) return undefined;
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`)
    .then((r) => r.json())
    .catch(() => []);
  const shell = pages.find((p) => p.url === SHELL);
  if (!shell) return undefined;
  const socket = new WebSocket(shell.webSocketDebuggerUrl);
  return new Promise((done) => {
    const end = (value) => {
      socket.close();
      done(value);
    };
    setTimeout(() => end(undefined), 10_000).unref();
    socket.onerror = () => done(undefined);
    socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    socket.onmessage = ({ data }) => end(JSON.parse(data).result?.result?.value);
  });
}

const run = (file, list) => {
  try {
    return execFileSync(file, list, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
};
/** La versión que hay ahora en el disco. Un AppImage la lleva en el nombre. */
function installed() {
  if (process.platform === 'darwin') return run('plutil', ['-extract', 'CFBundleShortVersionString', 'raw', resolve(executable, '../../Info.plist')]);
  if (process.platform === 'win32') return run('powershell', ['-NoProfile', '-Command', `(Get-Item '${executable}').VersionInfo.ProductVersion`]);
  return existsSync(executable.replace(/[^/]*$/, `Mandy-${wanted}-linux-${process.arch === 'arm64' ? 'arm64' : 'x86_64'}.AppImage`)) ? wanted : 'la vieja';
}
const running = () => (process.platform === 'win32' ? run('tasklist', ['/FI', 'IMAGENAME eq Mandy.exe', '/NH']).includes('Mandy.exe') : run('pgrep', ['-f', process.platform === 'darwin' ? executable : `Mandy-${wanted}|/tmp/.mount_|appimage_extracted`]) !== '');

console.log(`Antes: ${installed()}`);
// Lo que contesta GitHub a esta máquina: su API limita las consultas por dirección, y aquí se comparten.
const CASA = 'FaidersAltamar/mandy-descargas';
for (const url of [`https://github.com/${CASA}/releases/latest/download/version.json`, `https://api.github.com/repos/${CASA}/releases?per_page=20`]) {
  const reply = await fetch(url).catch((error) => ({ status: error.message, headers: new Headers() }));
  console.log(`${reply.status} ${url} (quedan: ${reply.headers.get('x-ratelimit-remaining') ?? 'sin límite'})`);
}
const ready = await until('la actualización, descargada y lista', 300, async () => (gone ? fail('Mandy se cerró sola') : evaluate(`chord.updates.ready().then((r) => r && r.name)`)));
console.log(`Lista: ${ready}`);
void evaluate('chord.updates.restart()');
await until('que la copia vieja se cierre', 60, () => gone);
await until(`que quede instalada la ${wanted} (hay: ${installed()})`, 240, () => installed().startsWith(wanted));
console.log(`Después: ${installed()}`);
await until('que se vuelva a abrir', 90, running);
await sleep(10_000);
if (!running()) fail('Se abrió y se cerró');
if (process.platform === 'darwin') execFileSync('codesign', ['--verify', '--deep', '--strict', resolve(executable, '../../..')], { stdio: 'inherit' });
console.log('Se actualizó y volvió a abrirse.');
process.exit(0);
