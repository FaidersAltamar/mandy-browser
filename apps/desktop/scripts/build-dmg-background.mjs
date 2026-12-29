// Draws the Mac installer's window (the .dmg's background) into build/dmg:
//   background.png, @2x            Apple has notarized Mandy: it just opens
//   background-open-anyway.png, @2x  it hasn't: how to open it the first time
// electron-builder.config.ts picks one, and places the icons where the cards are (DMG there).
// Finder writes the icons' names in black over a picture, in dark mode too, so it's always light under them.
// Playwright draws it with the Chrome installed here. Usage: pnpm --filter @chord/desktop dmg-background
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { DMG } from '../dmg-layout.ts';

const root = join(import.meta.dirname, '..');
const out = join(root, 'build', 'dmg');
const font = readFileSync(join(root, 'src/renderer/assets/fonts/Onest-latin.woff2')).toString('base64');
const { width, height, app, applications } = DMG;
const CARD = 176;
/** From the icon's center up to its card's top; the name goes under the icon, inside it. */
const ABOVE = 76;
const card = ({ x, y }) => `<i class="card" style="left:${x - CARD / 2}px;top:${y - ABOVE}px"></i>`;

/** A field of dots, larger toward the bottom corners, as on antidect.com. */
function dots() {
  const step = 11;
  let all = '';
  for (let y = step / 2; y < height; y += step)
    for (let x = step / 2; x < width; x += step) {
      const side = Math.abs(x - width / 2) / (width / 2);
      const r = 2.6 * Math.max(0, (y / height) * 0.75 + side * 0.65 - 0.62);
      if (r > 0.25) all += `<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}"/>`;
    }
  return `<svg class="dots" width="${width}" height="${height}">${all}</svg>`;
}

const page = (openAnyway) => `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Onest; src: url(data:font/woff2;base64,${font}); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
body { position: relative; width: ${width}px; height: ${height}px; overflow: hidden; font-family: Onest; color: #0b1638; text-align: center;
  background: radial-gradient(90% 70% at 50% 0%, #fff 20%, transparent), linear-gradient(#f6faff, #bfdafd); }
.dots { position: absolute; inset: 0; fill: #0b3fd9; opacity: .2; }
h1 { position: absolute; inset: 30px 0 auto; font-size: 27px; font-weight: 750; letter-spacing: -.03em; line-height: 1.2; }
h1 b { color: #0b3fd9; font-weight: inherit; }
.card { position: absolute; width: ${CARD}px; height: ${CARD}px; border-radius: 30px; background: rgb(255 255 255 / .82); border: 1px solid #fff; box-shadow: 0 14px 34px -12px rgb(0 48 180 / .28), 0 1px 3px rgb(0 48 180 / .08); }
.arrow { position: absolute; left: ${(app.x + applications.x) / 2 - 38}px; top: ${app.y - 22}px; }
p { position: absolute; inset: 310px 0 auto; font-size: 12.5px; line-height: 1.5; color: #33416b; }
p b { color: #0b1638; font-weight: 650; }
</style>${dots()}
<h1>Arrastra <b>Mandy</b> a Aplicaciones</h1>
${card(app)}${card(applications)}
<svg class="arrow" width="76" height="44" fill="none" stroke="#0b3fd9" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 22H69M52 5l17 17-17 17"/></svg>
${openAnyway ? '<p><b>¿Tu Mac no la deja abrir la primera vez?</b><br>Ajustes del Sistema → Privacidad y seguridad → Abrir igualmente</p>' : ''}`;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, openAnyway] of [
  ['background', false],
  ['background-open-anyway', true],
])
  for (const scale of [1, 2]) {
    const tab = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
    await tab.setContent(page(openAnyway));
    await tab.evaluate('document.fonts.ready');
    await tab.screenshot({ path: join(out, `${name}${scale === 2 ? '@2x' : ''}.png`) });
    await tab.close();
  }
await browser.close();
