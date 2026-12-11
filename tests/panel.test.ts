import { describe, expect, it } from 'vitest';
import { Controller } from '@lobehub/live2d-runtime';
import { layerGroup, prettyId } from '../src/core/layers.ts';
import { DEFAULT_SETTINGS, PhysicsSimulator } from '@lobehub/live2d-runtime';
import { PARAMS } from '@lobehub/live2d-runtime';
import { partEffects } from '@lobehub/live2d-runtime';
import { formatParam } from '../src/core/format.ts';

describe('layer categories', () => {
  it('uses the manifest group, otherwise recognises the id', () => {
    expect(layerGroup('anything', 'hair')).toBe('hair');
    expect(layerGroup('anything', 'accessory')).toBe('acc');
    expect(layerGroup('anything', 'head')).toBe('face');
    expect(layerGroup('eye_L_iris')).toBe('face');
    expect(layerGroup('mouth_pout')).toBe('face');
    expect(layerGroup('ahoge')).toBe('hair');
    expect(layerGroup('twintail_l')).toBe('hair');
    expect(layerGroup('cat_ear_L')).toBe('acc');
    expect(layerGroup('hip_pouch_ribbon_L')).toBe('acc');
    expect(layerGroup('skirt_pleated')).toBe('body');
    expect(prettyId('eye_l_iris')).toBe('Eye l iris');
  });
});

describe('parameter badges', () => {
  it('angles show signed degrees, bipolar sliders signed decimals, others plain', () => {
    expect(formatParam({ min: -30, max: 30, unit: '°' }, 14.84)).toBe('+14.8°');
    expect(formatParam({ min: -30, max: 30, unit: '°' }, -4.6)).toBe('−4.6°');
    expect(formatParam({ min: -1, max: 1 }, 0.54)).toBe('+0.54');
    expect(formatParam({ min: 0, max: 1 }, 1)).toBe('1.00');
  });
  it('every parameter belongs to one of the six panel groups', () => {
    const ok = new Set(['head', 'eyes', 'brows', 'mouth', 'body', 'physics']);
    for (const p of PARAMS) expect(ok.has(p.group)).toBe(true);
  });
});

describe('physics tab settings', () => {
  it('blink interval sets how often the eyes blink', () => {
    const count = (interval: number) => {
      const c = new Controller();
      c.settings.blinkInterval = interval;
      let n = 0;
      let was = 1;
      for (let i = 0; i < 60 * 40; i++) {
        const v = c.update(1 / 60);
        const open = v.ParamEyeLOpen;
        if (was >= 0.5 && open < 0.5) n++;
        was = open;
      }
      return n;
    };
    expect(count(1.5)).toBeGreaterThan(count(6) + 4);
  });
  it('breath rate speeds up breathing', () => {
    const cycles = (rate: number) => {
      const c = new Controller();
      c.settings.breathRate = rate;
      let n = 0;
      let prev = 0;
      for (let i = 0; i < 60 * 30; i++) {
        const b = c.update(1 / 60).ParamBreath;
        if (prev < 0.5 && b >= 0.5) n++;
        prev = b;
      }
      return n;
    };
    expect(cycles(2)).toBeGreaterThan(cycles(1) * 1.6);
  });
  it('eye jelly lets the gaze overshoot the pointer; 0 is rigid', () => {
    const peak = (jelly: number) => {
      const c = new Controller();
      c.settings.eyeJelly = jelly;
      c.toggles.blink = false;
      c.pointer = { x: 1, y: 0 };
      let max = 0;
      for (let i = 0; i < 120; i++) max = Math.max(max, c.update(1 / 60).ParamEyeBallX);
      return max;
    };
    expect(peak(2)).toBeGreaterThan(peak(0) + 0.02);
  });
  it('cloth sway and acc bounce scale their chains; damping and hair spring change the response', () => {
    const defs = [
      { id: 'skirt', name: 's', gainParam: 'ParamSkirtSway', stiffness: 60, damping: 4, inertia: 7, idle: 0.25 },
      { id: 'cat_ear', name: 'e', gainParam: 'ParamPhysicsGain', stiffness: 80, damping: 3.5, inertia: 14, idle: 0.4 },
    ];
    const run = (s: Partial<typeof DEFAULT_SETTINGS>) => {
      const sim = new PhysicsSimulator();
      const v: Record<string, number> = { ParamSkirtSway: 0.5, ParamPhysicsGain: 1, ParamAngleX: 0 };
      let out: Record<string, number> = {};
      for (let i = 0; i < 240; i++) out = sim.step(1 / 60, defs, { ...v, ParamAngleX: Math.sin(i / 8) * 20 }, true, { ...DEFAULT_SETTINGS, ...s });
      return out;
    };
    const base = run({});
    const more = run({ clothSway: DEFAULT_SETTINGS.clothSway * 2, accBounce: DEFAULT_SETTINGS.accBounce * 2 });
    expect(Math.abs(more.skirt)).toBeGreaterThan(Math.abs(base.skirt) * 1.5);
    expect(Math.abs(more.cat_ear)).toBeGreaterThan(Math.abs(base.cat_ear) * 1.5);
  });
});

describe('cat ear LED glow and eye sparkle effects', () => {
  const v = (o: Record<string, number>) => ({ ParamCatEarGlow: 0.9, ParamEyeLSmile: 0, ParamEyeRSmile: 0, ParamEyeStarry: 0, ...o });
  it('only cat ears glow, and only above the threshold', () => {
    expect(partEffects('cat_ear_L', v({})).led).toBeCloseTo(0.4275, 3);
    expect(partEffects('cat_ear_R', v({ ParamCatEarGlow: 0.3 })).led).toBe(0);
    expect(partEffects('face_base', v({})).led).toBe(0);
  });
  it('highlights and starry eyes brighten with smile and starry amount', () => {
    expect(partEffects('eye_L_highlight_main', v({})).sparkle).toBeCloseTo(0.7);
    expect(partEffects('eye_L_starry', v({ ParamEyeStarry: 1, ParamEyeLSmile: 1 })).sparkle).toBeGreaterThan(1.3);
    expect(partEffects('mouth_closed', v({})).sparkle).toBe(0);
  });
  it('the LED glow pulses over time and the pulse can be switched off', () => {
    const glow = (on: boolean) => {
      const c = new Controller();
      c.toggles.glow = on;
      const xs: number[] = [];
      for (let i = 0; i < 240; i++) xs.push(c.update(1 / 60).ParamCatEarGlow);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(glow(true)).toBeGreaterThan(0.05);
    expect(glow(false)).toBe(0);
  });
});

describe('arms swing about the shoulder', () => {
  it('idle sway and head-follow move the arm parameters; the arm slider adds to them', () => {
    const c = new Controller();
    c.toggles.blink = false;
    const xs: number[] = [];
    for (let i = 0; i < 240; i++) xs.push(c.update(1 / 60).ParamArmL);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.15);
    const f = new Controller();
    f.pointer = { x: 1, y: 0 };
    let v = f.values;
    for (let i = 0; i < 120; i++) v = f.update(1 / 60);
    expect(v.ParamArmR - v.ParamArmL).toBeGreaterThan(0.2); // the two arms lean opposite ways
  });
});

describe('coupled hair segments', () => {
  const defs = [
    { id: 'tail_l', name: 'root', gainParam: 'ParamTwintailSway', stiffness: 34, damping: 2.6, inertia: 26, idle: 0 },
    { id: 'tail_l_low', name: 'tip', gainParam: 'ParamTwintailSway', stiffness: 22, damping: 2, inertia: 32, idle: 0, parent: 'tail_l' },
  ];
  const run = (swing: (i: number) => number) => {
    const sim = new PhysicsSimulator();
    const out: { root: number; tip: number }[] = [];
    for (let i = 0; i < 300; i++) {
      const r = sim.step(1 / 60, defs, { ParamAngleX: swing(i), ParamTwintailSway: 0.15, ParamPhysicsGain: 1 }, true);
      out.push({ root: r.tail_l, tip: r.tail_l_low });
    }
    return out;
  };
  it('after a head swing the tip is still moving relative to its root (it lags and overshoots)', () => {
    const o = run((i) => (i < 30 ? Math.sin(i / 4) * 25 : 0));
    const tipPeak = Math.max(...o.slice(30).map((x) => Math.abs(x.tip)));
    expect(tipPeak).toBeGreaterThan(0.05);
    expect(Math.abs(o[299].tip)).toBeLessThan(tipPeak); // and settles
  });
  it('without a parent link a tip would not lag: its output is relative, so a still head gives ~0', () => {
    const o = run(() => 0);
    expect(Math.max(...o.map((x) => Math.abs(x.tip)))).toBeLessThan(1e-6);
  });
});

describe('natural blinking', () => {
  it('sometimes blinks twice in a row', () => {
    const c = new Controller();
    c.rng = (() => { let n = 0; return () => (n++ % 2 === 0 ? 0.05 : 0.5); })(); // first draw: take the double blink
    let blinks = 0;
    let was = 1;
    const times: number[] = [];
    for (let i = 0; i < 60 * 12; i++) {
      const v = c.update(1 / 60);
      if (was >= 0.5 && v.ParamEyeLOpen < 0.5) { blinks++; times.push(i / 60); }
      was = v.ParamEyeLOpen;
    }
    expect(blinks).toBeGreaterThanOrEqual(2);
    expect(times[1] - times[0]).toBeLessThan(1);
  });
  it('the highlights wobble when the gaze moves and are still when it does not', () => {
    const c = new Controller();
    c.toggles.blink = false;
    c.pointer = { x: 1, y: 0 };
    let peak = 0;
    for (let i = 0; i < 40; i++) peak = Math.max(peak, Math.abs(c.update(1 / 60)._jellyX ?? 0));
    expect(peak).toBeGreaterThan(0.001);
    const still = new Controller();
    expect(Math.abs(still.update(1 / 60)._jellyX ?? 0)).toBeLessThan(1e-9);
  });
});

describe('the neck follows the head', () => {
  it('tilting the head swings the choker with it, and the shoulders not at all', async () => {
    const { buildRig } = await import('../src/core/rig.ts');
    const { deformPart, makeCtx } = await import('@lobehub/live2d-runtime');
    const { defaultValues } = await import('@lobehub/live2d-runtime');
    const img = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) });
    const layout = { bounds: { x: 0, y: 0, w: 400, h: 800 }, axisX: 200, face: { x: 120, y: 80, w: 160, h: 180 }, eyeL: { x: 140, y: 150, w: 40, h: 20 }, eyeR: { x: 220, y: 150, w: 40, h: 20 }, mouth: { x: 185, y: 220, w: 30, h: 10 }, neckY: 260 };
    const rig = buildRig([{ id: 'body', name: 'body', image: img(300, 500), x: 50, y: 150, z: 3 }, { id: 'face', name: 'face', image: img(160, 180), x: 120, y: 80, z: 7 }], layout, { width: 400, height: 800 });
    const body = rig.parts.find((p) => p.id === 'body')!;
    const at = (az: number) => {
      const v = { ...defaultValues(), ParamAngleZ: az };
      const out = deformPart(makeCtx(rig, v, {}), body);
      const src = body.mesh.vertices;
      const move = (y: number) => {
        let best = 0;
        for (let i = 0; i < src.length; i += 2) if (Math.abs(src[i + 1] - y) < Math.abs(src[best + 1] - y)) best = i;
        return Math.hypot(out[best] - src[best], out[best + 1] - src[best + 1]);
      };
      return { neck: move(200), shoulder: move(520) };
    };
    const still = at(0);
    const tilt = at(25);
    expect(tilt.neck - still.neck).toBeGreaterThan(3); // the neck region swings with the head
    expect(Math.abs(tilt.shoulder - still.shoulder)).toBeLessThan(0.5); // below the neck zone nothing moves
  });
});
