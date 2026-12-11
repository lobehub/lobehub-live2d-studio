import { describe, expect, it } from 'vitest';
import { Controller, EXPRESSIONS, MOTION_DURATION, type MotionId } from '../src/core/controller.ts';
import { PARAM_BY_ID } from '../src/core/params.ts';

describe('motions and expressions', () => {
  it('has at least 14 expressions and 11 motions', () => {
    expect(Object.keys(EXPRESSIONS).length).toBeGreaterThanOrEqual(14);
    expect(Object.keys(MOTION_DURATION).length).toBeGreaterThanOrEqual(11);
  });

  it('every expression stays inside the parameter ranges', () => {
    for (const [id, values] of Object.entries(EXPRESSIONS)) {
      for (const [k, v] of Object.entries(values)) {
        const p = PARAM_BY_ID[k];
        expect(p, `${id}.${k}`).toBeDefined();
        expect(v, `${id}.${k}`).toBeGreaterThanOrEqual(p.min);
        expect(v, `${id}.${k}`).toBeLessThanOrEqual(p.max);
      }
    }
  });

  it('every motion moves something while it plays and ends', () => {
    for (const id of Object.keys(MOTION_DURATION) as MotionId[]) {
      const rest = new Controller();
      rest.toggles = { follow: false, blink: false, breath: false, physics: false, glow: false };
      const c = new Controller();
      c.toggles = { ...rest.toggles };
      c.triggerMotion(id);
      let moved = 0;
      const dur = MOTION_DURATION[id];
      for (let t = 0; t < dur - 0.05; t += 0.05) {
        const a = c.update(0.05);
        const b = rest.update(0.05);
        for (const k of Object.keys(a)) moved = Math.max(moved, Math.abs((a[k] ?? 0) - (b[k] ?? 0)));
      }
      expect(moved, id).toBeGreaterThan(0.05);
      for (let i = 0; i < 12; i++) c.update(0.05);
      expect(c.activeMotions(), id).toEqual([]);
    }
  });
});
