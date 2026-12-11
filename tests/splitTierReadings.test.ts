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

/** The ultra tier redraws the body and front hair without the skirt, legs and hat, so the other tiers' versions of them must not be mixed in. */
describe('the body and front hair of the ultra tier and of the lower tiers are kept apart', () => {
  const open = async (tierId: string, ...ids: string[]) => {
    const session = new SplitSession(new Blob(['x']), 'work', { onAssemble: () => {}, onAuthError: () => {} });
    await session.init({ assemble: false });
    await session.restore(layers(...ids), { assemble: false, tierId });
    return session;
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('leaves the standard body and front hair out when going up to ultra, and brings them back', async () => {
    const session = await open('standard', 'back_hair', 'front_hair', 'body', 'arm_l', 'arm_r');
    session.setTier('ultra');
    await flush();
    const up = assembled.at(-1)!;
    expect(up).toContain('back_hair');
    expect(up).not.toContain('body');
    expect(up).not.toContain('front_hair');
    session.setTier('standard');
    await flush();
    expect(assembled.at(-1)).toContain('body');
  });
});

/** Going down from a split drawn at a higher tier showed a body without its skirt and legs and a front hair without its hat. */
describe('a split cannot go down a tier once the higher one is drawn', () => {
  it('stays at the ultra tier', async () => {
    const session = new SplitSession(new Blob(['x']), 'work', { onAssemble: () => {}, onAuthError: () => {} });
    await session.init({ assemble: false });
    await session.restore(layers('back_hair', 'front_hair', 'body', 'skirt', 'leg_l', 'headwear'), { assemble: false, tierId: 'ultra' });
    expect(session.getSnapshot().floorTierId).toBe('ultra');
    session.setTier('standard');
    session.setTier('fine');
    expect(session.getSnapshot().tierId).toBe('ultra');
  });

  it('can go down while nothing of the higher tier is drawn', async () => {
    const session = new SplitSession(new Blob(['x']), 'work', { onAssemble: () => {}, onAuthError: () => {} });
    await session.init({ assemble: false });
    session.setTier('fine');
    session.setTier('standard');
    expect(session.getSnapshot().tierId).toBe('standard');
  });
});
