import { Flexbox, Text } from '@lobehub/ui';

import { t } from '../../i18n.ts';
import { PanelBlock } from '../PanelBlock.tsx';

export const IDEA_IDS = ['kendo', 'maid', 'witch', 'pilot', 'idol', 'miko', 'cyber', 'elf'] as const;

/** Character starting points that suit splitting; picking one fills the prompt and opens the generate tab. */
export function IdeasPane({ onPick }: { onPick: (prompt: string) => void }) {
  return (
    <Flexbox data-testid="ideas" gap={8}>
      <PanelBlock padding={12}>
        <Text fontSize={12} type={'secondary'}>{t('idea.hint')}</Text>
      </PanelBlock>
      {IDEA_IDS.map((id) => (
        <PanelBlock clickable data-idea={id} gap={4} key={id} onClick={() => onPick(t(`idea.${id}.prompt`))} padding={10}>
          <Text weight={600}>{t(`idea.${id}.title`)}</Text>
          <Text ellipsis={{ rows: 3 }} fontSize={12} type={'secondary'}>{t(`idea.${id}.prompt`)}</Text>
        </PanelBlock>
      ))}
    </Flexbox>
  );
}
