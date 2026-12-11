/**
 * Headless export: runs the same split + rig pipeline as the web app on an image and writes
 * rig.json, parts/*.png, manifest.json and a ZIP to an output folder.
 *
 *   pnpm export-sample <input.png> [outDir]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { buildRig } from '../src/core/rig.ts';
import { autoSplit } from '../src/core/segmentation.ts';
import { buildPartsZip, makeManifest, rigToJson } from '../src/core/zip.ts';

const input = process.argv[2];
if (!input) throw new Error('usage: pnpm export-sample <input.png> [outDir]');
const out = process.argv[3] ?? 'out';

const png = PNG.sync.read(readFileSync(input));
const img = { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) };
const split = autoSplit(img);
if (!split) throw new Error('no foreground character found in ' + input);

const rig = buildRig(split.parts, split.layout, { width: img.width, height: img.height });
mkdirSync(join(out, 'parts'), { recursive: true });

const pngs: Record<string, Uint8Array> = {};
for (const p of split.parts) {
  const o = new PNG({ width: p.image.width, height: p.image.height });
  o.data = Buffer.from(p.image.data);
  const bytes = PNG.sync.write(o);
  pngs[p.id] = bytes;
  writeFileSync(join(out, 'parts', `${p.id}.png`), bytes);
  console.log(`parts/${p.id}.png  ${p.image.width}x${p.image.height}  ${bytes.length} bytes  mesh ${rig.parts.find((r) => r.id === p.id)!.mesh.cols}x${rig.parts.find((r) => r.id === p.id)!.mesh.rows}`);
}
const manifest = makeManifest(split.parts, rig.canvas, split.layout);
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
writeFileSync(join(out, 'rig.json'), rigToJson(rig));
const zip = buildPartsZip(pngs, manifest, rig);
writeFileSync(join(out, 'parts.zip'), zip);
console.log(`rig.json  ${rigToJson(rig).length} chars, ${rig.parameters.length} parameters, ${rig.deformers.length} deformers`);
console.log(`parts.zip ${zip.length} bytes`);
