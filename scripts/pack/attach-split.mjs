/**
 * Keeps the raw split with a built-in sample, so opening it can go back to the layer list like a saved work does.
 *
 *   node scripts/pack/attach-split.mjs <workdir> <sampleId> [layersDir=layers] [tier=fine]
 *
 * <workdir> is the one `build.mjs` used: base.png (the picture the split started from) and <layersDir>/<id>.png (every layer as drawn).
 * They are written to public/sample/<sampleId>/ as lossless WebP (a fifth of the PNG size) with `split` in manifest.json.
 * Only layers the split panel knows are kept (the ultra ones too, when the tier is `ultra`). Needs ImageMagick (`convert`).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [work, sampleId, layersDir = 'layers', tier = 'fine'] = process.argv.slice(2);
if (!work || !sampleId) throw new Error('usage: attach-split.mjs <workdir> <sampleId> [layersDir] [tier]');
const out = resolve(new URL('../..', import.meta.url).pathname, 'public/sample', sampleId);
const manifestPath = join(out, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

const webp = (from, to) => execFileSync('convert', [from, '-define', 'webp:lossless=true', '-define', 'webp:method=6', '-quality', '100', to]);
const KEEP = new Set([
  'back_hair', 'front_hair', 'hair_side_l', 'hair_side_r', 'hair_tip_l', 'hair_tip_r', 'body', 'arm_l', 'arm_r',
  'face', 'brow', 'nose_shadow', 'blush', 'mouth_cavity', 'mouth_lip', 'eye_sclera', 'eye_iris', 'eye_highlight', 'eye_lashes',
  'eyes_closed', 'eyes_smile', 'eyes_starry', 'mouth_open', 'mouth_a', 'mouth_i', 'mouth_o', 'mouth_smile',
  // the ultra tier
  'skirt', 'leg_l', 'leg_r', 'headwear', 'hair_ornament', 'chest_bow', 'waist_ornament', 'ahoge', 'cat_ear_l', 'cat_ear_r', 'tail',
]);
const dir = join(work, layersDir);
const layers = readdirSync(dir).filter((f) => f.endsWith('.png') && KEEP.has(f.slice(0, -4))).sort().map((f) => ({ file: `split-${f.slice(0, -4)}.webp`, id: f.slice(0, -4), from: join(dir, f) }));
webp(join(work, 'base.png'), join(out, 'split-source.webp'));
for (const l of layers) webp(l.from, join(out, l.file));
manifest.split = { layers: layers.map(({ file, id }) => ({ file, id })), source: { file: 'split-source.webp' }, tier };
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
const total = [...layers.map((l) => l.file), 'split-source.webp'].reduce((n, f) => n + statSync(join(out, f)).size, 0);
console.log(`${sampleId}: ${layers.length} layers, ${(total / 1e6).toFixed(1)} MB`);
