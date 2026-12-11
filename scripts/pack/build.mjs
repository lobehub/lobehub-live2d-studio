/**
 * Builds one built-in sample character from a front-view picture, the same way the studio's split does it.
 *
 *   node scripts/pack/build.mjs <workdir> <sampleId> [--draw] [--extra id=prompt ...]
 *
 * <workdir> holds base.png (the character on white, 2:3). Every generated layer is cached in <workdir>/layers/, so a rerun only
 * draws what is missing. Needs: the `lh` CLI (signed in, with image budget), a Vite dev server for the repo
 * (STUDIO_URL, default http://localhost:5174), and playwright-core + a Chromium (PLAYWRIGHT_CORE / CHROMIUM).
 * Output: public/sample/<sampleId>/{manifest.json,*.png,thumb.png}.
 */
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [work, sampleId, ...flags] = process.argv.slice(2);
const draw = flags.includes('--draw');
const FULL = ['back_hair', 'front_hair', 'hair_side_l', 'hair_side_r', 'hair_tip_l', 'hair_tip_r', 'body', 'arm_l', 'arm_r'];
const CLOSE = ['face', 'brow', 'nose_shadow', 'blush', 'mouth_cavity', 'mouth_lip', 'eye_sclera', 'eye_iris', 'eye_highlight', 'eye_lashes', 'eyes_closed', 'eyes_smile', 'eyes_starry', 'mouth_open', 'mouth_a', 'mouth_i', 'mouth_o', 'mouth_smile'];
const cfg = existsSync(join(work, 'config.json')) ? JSON.parse(readFileSync(join(work, 'config.json'), 'utf8')) : {};
const full = cfg.full ?? FULL, close = cfg.closeups ?? CLOSE;

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? '/home/ubuntu/develop/lobe-pet/node_modules/playwright-core');
const here = new URL('.', import.meta.url).pathname;
const repo = resolve(here, '../..');
const LAYERS_DIR = cfg.layersDir ?? 'layers';
mkdirSync(join(work, LAYERS_DIR), { recursive: true });
const out = join(repo, 'public/sample', sampleId);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });
const page = await browser.newPage();
page.on('crash', () => console.log('PAGE CRASH')); page.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 200))); page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`${process.env.STUDIO_URL ?? 'http://localhost:5174'}/scripts/pack/harness.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });

const prep = await page.evaluate(([b, l]) => window.prep(b, l), [readFileSync(join(work, 'base.png')).toString('base64'), cfg.layout ?? null]);
const refs = { full: prep.ref, ...prep.crops };
const upload = (key) => {
  const f = join(work, `ref_${key}.${refs[key].type === 'image/png' ? 'png' : 'jpg'}`);
  writeFileSync(f, Buffer.from(refs[key].b64, 'base64'));
  return JSON.parse(execFileSync('lh', ['file', 'upload', f, '--json'], { encoding: 'utf8' })).url;
};
if (flags.includes('--refs')) {
  for (const key of Object.keys(refs)) { const f = join(work, `ref_${key}.${refs[key].type === 'image/png' ? 'png' : 'jpg'}`); writeFileSync(f, Buffer.from(refs[key].b64, 'base64')); }
  console.log('refs written (no layers drawn)');
  await browser.close();
  process.exit(0);
}
const plan = await page.evaluate(([a, b, c]) => window.plan(a, b, c), [full, close, cfg.ultra ?? []]);
const extra = cfg.extra ?? {}; // { id: { prompt, ref, aspect, resolution } } characters with parts the standard set does not cover
Object.assign(plan, extra);
const ids = Object.keys(plan);

if (draw) {
  const urls = {};
  for (const id of ids) urls[plan[id].ref] ??= upload(plan[id].ref);
  const pending = ids.filter((id) => !existsSync(join(work, LAYERS_DIR, `${id}.png`)));
  console.log(`drawing ${pending.length} of ${ids.length} layers`);
  const gen = join(repo, 'scripts/nanobanana/generate.py');
  let broke = false;
  const run = (id) => new Promise((ok) => {
    const target = join(work, LAYERS_DIR, `${id}.png`);
    const attempt = (n) => {
      if (broke) return ok();
      const p = spawn('python3', [gen, target, plan[id].prompt, urls[plan[id].ref], `aspectRatio=${plan[id].aspect}`, `resolution=${plan[id].resolution}`], { env: process.env });
      let log = '';
      p.stdout.on('data', (d) => (log += d));
      p.stderr.on('data', (d) => (log += d));
      p.on('close', () => {
        if (existsSync(target)) { console.log('ok', id); return ok(); }
        if (/Insufficient budget/i.test(log)) { broke = true; console.log('NO BUDGET'); return ok(); }
        if (n < 3) return attempt(n + 1);
        console.log('FAILED', id, log.slice(-160).replace(/\n/g, ' '));
        ok();
      });
    };
    attempt(1);
  });
  const queue = [...pending];
  await Promise.all(Array.from({ length: 6 }, async () => { for (let id; (id = queue.shift()); ) await run(id); }));
}

// layers go to the page one by one: a single message with every picture can exceed what the browser accepts
const missing = [];
await page.evaluate(() => { window.__files = {}; });
for (const id of ids) {
  const f = join(work, LAYERS_DIR, `${id}.png`);
  if (!existsSync(f)) { missing.push(id); continue; }
  await page.evaluate(([k, v]) => { window.__files[k] = v; }, [id, readFileSync(f).toString('base64')]);
}
if (missing.length) console.log('missing layers:', missing.join(', '));
const res = await page.evaluate(([n, i]) => window.assemble(n, i, window.__files), [cfg.name ?? sampleId, ids]);
for (const e of res.entries) writeFileSync(join(out, e.name), Buffer.from(e.b64, 'base64'));
writeFileSync(join(out, 'manifest.json'), JSON.stringify(res.manifest, null, 2));
console.log('warnings', JSON.stringify(res.warnings), 'parts', res.manifest.parts.length);
await browser.close();
