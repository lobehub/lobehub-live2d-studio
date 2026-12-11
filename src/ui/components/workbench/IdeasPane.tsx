import { Flexbox, Text } from '@lobehub/ui';
import { Lightbulb } from 'lucide-react';

import { t } from '../../i18n.ts';

export const IDEA_IDS = ['kendo', 'maid', 'witch', 'pilot', 'idol', 'miko', 'cyber', 'elf'] as const;

/** Character starting points that suit splitting, as chips above the prompt: picking one fills the prompt for editing. */
export function IdeaChips({ onPick }: { onPick: (prompt: string) => void }) {
  return (
    <Flexbox data-testid="ideas" gap={6}>
      <Flexbox align={'center'} gap={4} horizontal>
        <Lightbulb size={12} />
        <Text fontSize={12} type={'secondary'}>{t('idea.hint')}</Text>
      </Flexbox>
      <Flexbox gap={6} horizontal style={{ flexWrap: 'wrap' }}>
        {IDEA_IDS.map((id) => (
          <button
            data-idea={id}
            key={id}
            onClick={() => onPick(t(`idea.${id}.prompt`))}
            style={{ background: 'transparent', border: '1px solid var(--lobe-color-border, rgba(128,128,128,.3))', borderRadius: 999, color: 'inherit', cursor: 'pointer', fontSize: 12, padding: '2px 10px' }}
            title={t(`idea.${id}.prompt`)}
            type="button"
          >
            {t(`idea.${id}.title`)}
          </button>
        ))}
      </Flexbox>
    </Flexbox>
  );
}
