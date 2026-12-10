import { describe, expect, it } from 'vitest';

import { IDEA_IDS } from '../src/ui/components/workbench/IdeasPane.tsx';
import { setLang, t, type Lang } from '../src/ui/i18n.ts';

describe('character ideas', () => {
  for (const lang of ['zh', 'ja', 'en'] as Lang[]) {
    it(`every idea has a title and a prompt in ${lang}`, () => {
      setLang(lang);
      for (const id of IDEA_IDS) {
        expect(t(`idea.${id}.title`), `${lang} ${id} title`).not.toBe(`idea.${id}.title`);
        expect(t(`idea.${id}.prompt`).length, `${lang} ${id} prompt`).toBeGreaterThan(10);
      }
    });
  }
});
