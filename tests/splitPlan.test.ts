import { describe, expect, it } from 'vitest';

import { LAYERS, nearestRatio, paddedSize, TIERS, tierCredits, tierImages } from '../src/lib/splitPlan.ts';

describe('split plan', () => {
  it('picks the supported ratio closest to the picture', () => {
    expect(nearestRatio(1752, 2336)).toBe('3:4');
    expect(nearestRatio(1000, 1500)).toBe('2:3');
    expect(nearestRatio(2000, 2000)).toBe('1:1');
    expect(nearestRatio(1920, 1080)).toBe('1:1');
  });
  it('pads to the ratio without cropping or upscaling, within the size cap', () => {
    const a = paddedSize(1000, 1500, '3:4');
    expect(a.canvasW / a.canvasH).toBeCloseTo(0.75, 2);
    expect(a.canvasW).toBeGreaterThanOrEqual(Math.round(1000 * a.scale));
    expect(Math.max(a.canvasW, a.canvasH)).toBeLessThanOrEqual(2048);
    const small = paddedSize(300, 400, '3:4');
    expect(small.scale).toBe(1);
    expect(small).toMatchObject({ canvasH: 400, canvasW: 300 });
    const wide = paddedSize(1600, 800, '1:1');
    expect(wide.canvasW).toBe(wide.canvasH);
  });
  it('the basic tier is available and draws five layers, each with a prompt', () => {
    const basic = TIERS.find((t) => t.id === 'basic')!;
    expect(basic.available).toBe(true);
    expect(tierImages(basic)).toBe(5);
    for (const id of basic.layers) expect(LAYERS[id].length).toBeGreaterThan(20);
  });
  it('prices a split from the live per-image price, counting the reference picture', () => {
    const pricing = { units: [{ name: 'imageGeneration', rate: 0.04, strategy: 'fixed', unit: 'image' }, { name: 'imageInput', rate: 0.004, strategy: 'fixed', unit: 'image' }] };
    expect(tierCredits(TIERS[0], pricing)).toBe(5 * 44_000);
    expect(tierCredits(TIERS[0], null)).toBeUndefined();
  });
});
