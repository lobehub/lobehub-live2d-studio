import { describe, expect, it } from 'vitest';
import { resolveSamples } from '../src/lib/samples.ts';

describe('samples index', () => {
  it('resolves relative folders against the index address, so a CDN index works unchanged', () => {
    const list = resolveSamples({ samples: [{ base: 'claude/', id: 'claude', name: 'Claude', thumb: 'claude/thumb.png' }] }, 'https://cdn.example.com/studio/samples/index.json');
    expect(list).toEqual([{ base: 'https://cdn.example.com/studio/samples/claude/', id: 'claude', name: 'Claude', thumb: 'https://cdn.example.com/studio/samples/claude/thumb.png' }]);
  });

  it('keeps absolute addresses, adds the trailing slash, and names an entry by its id when it has no name', () => {
    const [a] = resolveSamples({ samples: [{ base: 'https://other.example.com/pack', id: 'x' }] }, 'https://cdn.example.com/index.json');
    expect(a.base).toBe('https://other.example.com/pack/');
    expect(a.name).toBe('x');
  });

  it('drops entries without an id or base, and duplicate ids', () => {
    const list = resolveSamples({ samples: [{ id: 'a' }, { base: 'b/' }, { base: 'a1/', id: 'a' }, { base: 'a2/', id: 'a' }, null] }, 'https://x.test/index.json');
    expect(list.map((x) => x.id)).toEqual(['a']);
    expect(list[0].base).toBe('https://x.test/a1/');
  });

  it('gives an empty list for anything that is not an index', () => {
    expect(resolveSamples(null, 'https://x.test/i.json')).toEqual([]);
    expect(resolveSamples({ samples: 3 }, 'https://x.test/i.json')).toEqual([]);
  });
  it('drops entries marked hidden', () => {
    const list = resolveSamples({ samples: [{ base: 'a/', id: 'a' }, { base: 'b/', hidden: true, id: 'b' }] }, 'https://cdn.example.com/index.json');
    expect(list.map((x) => x.id)).toEqual(['a']);
  });
});
