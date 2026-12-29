// Abre una copia instalada de Mandy, espera a que cargue su ventana, le hace una captura y la cierra
// (instaladores.yml, en mandy-descargas). Sin dependencias: habla con Mandy por el puerto de depuración de Chromium.
//
//   node scripts/ci/smoke-instalador.mjs <ejecutable> <captura.png> [argumentos de Mandy…]
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [executable, shot, ...extra] = process.argv.slice(2);
if (!executable || !shot) {
  console.error('Uso: smoke-instalador.mjs <ejecutable> <captura.png> [argumentos…]');
  process.exit(2);
}
const SHELL = 'chord://shell/';
const LIMIT_MS = 120_000;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const args = [`--user-data-dir=${mkdtempSync(join(tmpdir(), 'mandy-smoke-'))}`, '--remote-debugging-port=0', '--no-first-run', ...extra];
// El llavero de una máquina de GitHub pediría permiso y nadie puede contestar.
if (process.platform === 'darwin') args.push('--use-mock-keychain');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(executable, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });

let output = '';
let gone = null;
for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => (output += chunk));
child.once('error', (error) => (gone = `no arrancó: ${error.message}`));
child.once('exit', (code, signal) => (gone ??= `se cerró sola (código ${code}, señal ${signal})`));

function finish(problem) {
  if (problem) console.log(`::error::Mandy ${problem}\n${output.slice(-4000)}`);
  if (process.platform === 'win32' && child.pid) spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill();
  setTimeout(() => process.exit(problem ? 1 : 0), 3000);
}

async function pages() {
  const port = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(output)?.[1];
  if (!port) return [];
  return fetch(`http://127.0.0.1:${port}/json/list`)
    .then((r) => r.json())
    .catch(() => []);
}

/** Órdenes a una página, por su WebSocket. */
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = () => fail(new Error('la página no respondió'));
  });
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    waiting.get(message.id)?.(message.result);
  };
  return (method, params = {}) =>
    new Promise((done, fail) => {
      const n = ++id;
      waiting.set(n, done);
      setTimeout(() => fail(new Error(`${method} no respondió`)), 20_000);
      socket.send(JSON.stringify({ id: n, method, params }));
    });
}

async function run() {
  const until = Date.now() + LIMIT_MS;
  let shell;
  while (!shell) {
    if (gone) return gone;
    if (Date.now() > until) return `no mostró su ventana en ${LIMIT_MS / 1000} s`;
    await sleep(500);
    shell = (await pages()).find((p) => p.url === SHELL);
  }
  const send = await connect(shell.webSocketDebuggerUrl);
  // Cargada no basta: tiene que haber pintado algo que leer.
  let text = '';
  while (!text) {
    if (gone) return gone;
    if (Date.now() > until) return 'abrió su ventana, pero quedó vacía';
    await sleep(500);
    text = (await send('Runtime.evaluate', { expression: 'document.body.innerText.trim()', returnByValue: true }))?.result?.value ?? '';
  }
  await sleep(5000);
  if (gone) return gone;
  const capture = await send('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (capture?.data) writeFileSync(shot, Buffer.from(capture.data, 'base64'));
  console.log(
    `Mandy abrió. Páginas: ${(await pages()).map((p) => p.url || '(vacía)').join(', ')}\nTexto: ${text.replace(/\s+/g, ' ').slice(0, 200)}\nCaptura: ${capture?.data ? shot : 'no se pudo hacer'}`,
  );
  return null;
}

run()
  .catch((error) => `falló: ${error.message}`)
  .then(finish);
