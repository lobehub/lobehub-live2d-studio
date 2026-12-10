import { describe, expect, it, vi } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { splitWithImageModel } from '../src/core/aiSplit.ts';
import { buildRig } from '../src/core/rig.ts';
import { autoSplit } from '../src/core/segmentation.ts';
import { assembleLayered, buildPartsZip, layoutFromParts, makeManifest, readZip, resolvePartId, rigToJson } from '../src/core/zip.ts';
import { createImage } from '../src/core/image.ts';
import { syntheticCharacter } from './fixtures.ts';

describe('layered import', () => {
  it('maps file names to part ids', () => {
    expect(resolvePartId('face.png')).toBe('face');
    expect(resolvePartId('parts/Front_Hair.PNG')).toBe('front_hair');
    expect(resolvePartId('03_eye_l.png')).toBe('eye_l');
    expect(resolvePartId('bangs.png')).toBe('front_hair');
    expect(resolvePartId('random.png')).toBeNull();
  });
  it('assembles same-canvas PNGs without manifest, trimming to alpha bounds', () => {
    const mk = (x: number, y: number) => {
      const img = createImage(100, 100);
      for (let j = y; j < y + 10; j++) for (let i = x; i < x + 10; i++) img.data.set([200, 100, 100, 255], (j * 100 + i) * 4);
      return img;
    };
    const res = assembleLayered([
      { name: 'face.png', image: mk(20, 30) },
      { name: 'eye_l.png', image: mk(40, 50) },
      { name: 'junk.png', image: mk(1, 1) },
    ]);
    expect(res.parts.map((p) => p.id).sort()).toEqual(['eye_l', 'face']);
    expect(res.parts[0].x).toBe(20);
    expect(res.warnings.join()).toContain('junk.png');
    const layout = layoutFromParts(res.parts);
    expect(layout.face.x).toBe(20);
  });
  it('rejects mismatched canvases without a manifest', () => {
    expect(() => assembleLayered([{ name: 'face.png', image: createImage(10, 10) }, { name: 'body.png', image: createImage(20, 20) }])).toThrow();
  });
});

describe('export → import round trip', () => {
  const img = syntheticCharacter();
  const split = autoSplit(img)!;
  const rig = buildRig(split.parts, split.layout, { width: img.width, height: img.height });

  it('writes rig JSON with parameters, meshes and deformers', () => {
    const json = JSON.parse(rigToJson(rig));
    expect(json.format).toBe('lobehub-live2d-studio/rig@1');
    expect(json.parameters.map((p: { id: string }) => p.id)).toEqual(expect.arrayContaining(['ParamAngleX', 'ParamEyeLOpen', 'ParamBreath']));
    expect(json.parts[0].mesh.triangles.length).toBeGreaterThan(0);
    expect(json.deformers.length).toBeGreaterThan(3);
  });
  it('packs a ZIP with parts/*.png, manifest.json and rig.json that can be read back', () => {
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const pngs = Object.fromEntries(split.parts.map((p) => [p.id, fakePng]));
    const manifest = makeManifest(split.parts, { width: img.width, height: img.height }, split.layout);
    const zip = buildPartsZip(pngs, manifest, rig);
    const files = unzipSync(zip);
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['manifest.json', 'rig.json', 'parts/face.png', 'parts/front_hair.png']));
    expect(JSON.parse(strFromU8(files['manifest.json'])).parts).toHaveLength(split.parts.length);
    const back = readZip(zip);
    expect(back.pngs).toHaveLength(split.parts.length);
    expect(back.manifest?.canvas.width).toBe(img.width);
  });
});

describe('optional image-model split with fallback', () => {
  const img = syntheticCharacter();
  const split = autoSplit(img)!;
  const base = { source: img, sourcePng: new Uint8Array([1, 2, 3]), local: split.parts, decode: async () => img };

  it('falls back to the local pipeline when no API key is given (no network call)', async () => {
    const f = vi.fn();
    const res = await splitWithImageModel({ ...base, apiKey: '', fetchImpl: f as unknown as typeof fetch });
    expect(res.mode).toBe('local');
    expect(res.parts).toBe(split.parts);
    expect(f).not.toHaveBeenCalled();
  });
  it('keeps local parts for every part when the model request fails', async () => {
    const f = vi.fn(async () => ({ ok: false, status: 500 }) as Response);
    const res = await splitWithImageModel({ ...base, apiKey: 'k', fetchImpl: f as unknown as typeof fetch });
    expect(res.mode).toBe('local');
    expect(res.parts).toHaveLength(split.parts.length);
    expect(res.notes.length).toBe(split.parts.length);
    expect(f).toHaveBeenCalledTimes(split.parts.length);
  });
  it('uses a returned part image when it is valid', async () => {
    const piece = createImage(img.width, img.height);
    for (let y = 100; y < 160; y++) for (let x = 150; x < 250; x++) piece.data.set([10, 20, 30, 255], (y * img.width + x) * 4);
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: btoa('x') } }] } }] }) }) as unknown as Response);
    const res = await splitWithImageModel({ ...base, apiKey: 'k', fetchImpl: f as unknown as typeof fetch, decode: async () => piece });
    expect(res.mode).toBe('ai');
    expect(res.parts.find((p) => p.id === 'face')!.image.width).toBe(100);
  });
});
