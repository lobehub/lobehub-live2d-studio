import { PART_IDS, PART_NAMES, PART_Z } from './segmentation.ts';
import { trimTransparent } from './zip.ts';
import type { Part, PartId, RawImage } from '@lobehub/live2d-runtime';

export interface AiSplitOptions {
  apiKey?: string;
  model?: string;
  endpoint?: string;
  /** PNG bytes of the source illustration */
  sourcePng: Uint8Array;
  source: RawImage;
  /** locally split parts, used as the fallback for any part the model fails to return */
  local: Part[];
  decode: (bytes: Uint8Array) => Promise<RawImage>;
  fetchImpl?: typeof fetch;
  onProgress?: (done: number, total: number, id: PartId) => void;
}

export interface AiSplitResult {
  mode: 'ai' | 'local';
  parts: Part[];
  notes: string[];
}

const PROMPTS: Record<PartId, string> = {
  back_hair: 'the hair behind the head and shoulders (back hair), without the face or front bangs',
  twintail_l: "the character's left-hand-side (viewer's left) twin tail / side tail hair only",
  twintail_r: "the viewer's right-hand-side twin tail / side tail hair only",
  body: 'the neck, torso, clothes, arms and skirt only (no head, no hair)',
  face: 'the face skin base only: no eyes, no eyebrows, no mouth, no hair; fill hidden skin',
  eye_l: "the viewer's left eye only (eyelashes, sclera and iris)",
  eye_r: "the viewer's right eye only (eyelashes, sclera and iris)",
  mouth: 'the mouth only',
  front_hair: 'the front bangs and the side locks of hair in front of the face only',
};

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function coverage(img: RawImage): number {
  let n = 0;
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] > 16) n++;
  return n / (img.width * img.height);
}

/**
 * NanoBanana-style part separation through an image-editing model (Gemini `generateContent` image output).
 * Runs one request per part; any failure keeps the local heuristic part for that id.
 * Without an API key the whole thing is skipped and the local result is returned (mode "local").
 */
export async function splitWithImageModel(opt: AiSplitOptions): Promise<AiSplitResult> {
  const notes: string[] = [];
  const key = opt.apiKey?.trim();
  if (!key) {
    notes.push('no API key: using the local heuristic split');
    return { mode: 'local', parts: opt.local, notes };
  }
  const f = opt.fetchImpl ?? fetch;
  const model = opt.model?.trim() || 'gemini-2.5-flash-image';
  const url = `${opt.endpoint ?? 'https://generativelanguage.googleapis.com/v1beta'}/models/${model}:generateContent`;
  const b64 = toBase64(opt.sourcePng);
  const parts: Part[] = [];
  let aiCount = 0;
  let done = 0;
  const localById = new Map(opt.local.map((p) => [p.id, p]));
  for (const id of PART_IDS) {
    const local = localById.get(id);
    if (!local) continue;
    opt.onProgress?.(done++, localById.size, id);
    try {
      const res = await f(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Keep ONLY ${PROMPTS[id]} from this character illustration. Make everything else fully transparent. Keep the exact same canvas size, position and pixel colours. Output a PNG with alpha.`,
                },
                { inline_data: { mime_type: 'image/png', data: b64 } },
              ],
            },
          ],
          generationConfig: { responseModalities: ['IMAGE'] },
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { data: string }; inline_data?: { data: string } }[] } }[] };
      const img = json.candidates?.[0]?.content?.parts?.map((p) => p.inlineData ?? p.inline_data).find(Boolean);
      if (!img) throw new Error('no image in response');
      let raw = await opt.decode(fromBase64(img.data));
      if (raw.width !== opt.source.width || raw.height !== opt.source.height) throw new Error('returned size differs from the source');
      const cov = coverage(raw);
      const expected = (local.image.width * local.image.height) / (opt.source.width * opt.source.height);
      if (cov < 0.0005 || cov > Math.max(0.9, expected * 6)) throw new Error('implausible coverage');
      const t = trimTransparent(raw);
      if (!t) throw new Error('empty part');
      raw = t.image;
      parts.push({ id, name: PART_NAMES[id], image: raw, x: t.dx, y: t.dy, z: PART_Z[id] });
      aiCount++;
    } catch (e) {
      notes.push(`${id}: ${(e as Error).message} → local part`);
      parts.push(local);
    }
  }
  return { mode: aiCount > 0 ? 'ai' : 'local', parts, notes };
}
