import { beforeEach, describe, expect, it, vi } from 'vitest';

const assembled: string[][] = [];

vi.mock('../src/ui/nbSplit.ts', () => ({
  assembleSplit: vi.fn(async (_ctx: unknown, _name: string, _ids: string[], done: Map<string, unknown>) => {
    assembled.push([...done.keys()].sort());
    return { warnings: {} };
  }),
  detectExtras: vi.fn(async () => []),
  drawLayer: vi.fn(),
  layerDefaultPrompt: (id: string, tier: string) => `${tier}:${id}`,
  prepareSplit: vi.fn(async () => ({})),
}));

import { SplitSession } from '../src/ui/splitSession.ts';

const file = (id: string) => ({ id, name: `${id}.png` }) as unknown as File;
const layers = (...ids: string[]) => new Map(ids.map((id) => [id as never, file(id)]));

beforeEach(() => {
  assembled.length = 0;
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
});

/** A split kept at the fine (ultra) tier, switched to a lower one, showed a body without its skirt and legs and a front hair without its hat. */
describe('the body and front hair drawn in the ultra tier belong to that tier', () => {
  const open = async () => {
    const session = new SplitSession(new Blob(['x']), 'work', { onAssemble: () => {}, onAuthError: () => {} });
    await session.init({ assemble: false });
    await session.restore(layers('back_hair', 'front_hair', 'body', 'arm_l', 'arm_r', 'skirt', 'leg_l', 'leg_r', 'headwear'), { assemble: false, tierId: 'ultra' });
    return session;
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('leaves them out once the tier is not ultra', async () => {
    const session = await open();
    session.setTier('standard');
    await flush();
    const last = assembled.at(-1)!;
    expect(last).toContain('back_hair');
    expect(last).toContain('arm_l');
    expect(last).not.toContain('body');
    expect(last).not.toContain('front_hair');
    const states = Object.fromEntries(session.getSnapshot().layers.map((l) => [l.id, l.status]));
    expect(states.body).toBe('idle');
    expect(states.front_hair).toBe('idle');
    expect(states.back_hair).toBe('done');
  });

  it('puts them back when the tier returns to ultra', async () => {
    const session = await open();
    session.setTier('standard');
    await flush();
    session.setTier('ultra');
    await flush();
    const last = assembled.at(-1)!;
    expect(last).toContain('body');
    expect(last).toContain('front_hair');
    expect(last).toContain('skirt');
  });
});
