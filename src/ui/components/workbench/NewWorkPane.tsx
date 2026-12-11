import { Button, Flexbox, Text } from '@lobehub/ui';
import { Images, ImagePlus, RefreshCw, Wand2 } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';

import { t } from '../../i18n.ts';
import { useSnapshot } from '../../store.tsx';
import { PanelBlock } from '../PanelBlock.tsx';
import { Gate } from './Gate.tsx';
import type { Workbench } from './useWorkbench.ts';

const fire = (name: string) => () => window.dispatchEvent(new CustomEvent(name));

/** One way of starting a work: what it does, and the button that begins it. */
function StartCard({ disabled, hint, icon: Icon, id, onClick, title }: { disabled?: boolean; hint: ReactNode; icon: ComponentType<{ size?: number }>; id: string; onClick: () => void; title: string }) {
  return (
    <PanelBlock data-testid={`new-card-${id}`} gap={8} padding={12}>
      <Text weight={600}>{title}</Text>
      <Text fontSize={12} type={'secondary'}>{hint}</Text>
      <Button block data-testid={`new-${id}`} disabled={disabled} icon={<Icon size={14} />} onClick={onClick} size={'small'}>{title}</Button>
    </PanelBlock>
  );
}

/** The “New” tab: every way of creating a work is a card. Importing a layered file needs no account, so it sits outside the sign-in gate. */
export function NewWorkPane({ wb }: { wb: Workbench }) {
  const hasModel = !!useSnapshot().model;
  const cards = (
    <>
      <PanelBlock data-testid="new-card-generate" gap={8} padding={12}>
        <Text weight={600}>{t('sw.aiTitle')}</Text>
        <Text fontSize={12} type={'secondary'}>{t('sw.aiBody')}</Text>
        <Button block data-testid="new-generate" icon={<Wand2 size={14} />} onClick={fire('studio:newwork')} size={'small'}>{t('sw.byGenerate')}</Button>
      </PanelBlock>
      <PanelBlock data-testid="new-card-gallery" gap={8} padding={12}>
        <Text weight={600}>{t('sp.pickArtwork')}</Text>
        <Text fontSize={12} type={'secondary'}>{t('sp.emptyBody')}</Text>
        <Button block data-testid="new-gallery" icon={<Images size={14} />} onClick={fire('studio:gallery')} size={'small'}>{t('tab.works')}</Button>
        <Button block data-testid="new-upload" icon={<Wand2 size={14} />} onClick={fire('studio:upload')} size={'small'}>{t('sp.uploadOwn')}</Button>
      </PanelBlock>
    </>
  );
  return (
    <Flexbox data-testid="new-work-pane" gap={8}>
      {/* a usable account gets the cards directly; otherwise the gate explains why they are not there */}
      {wb.user && wb.ready && !wb.readOnly ? cards : <Gate wb={wb}>{cards}</Gate>}
      <StartCard hint={t('sw.byLocalHint')} icon={ImagePlus} id="local" onClick={fire('studio:local')} title={t('upload')} />
      <StartCard disabled={!hasModel} hint={t('sw.byResplitHint')} icon={RefreshCw} id="resplit" onClick={fire('studio:resplit')} title={t('resplitCurrent')} />
      <StartCard hint={t('sw.byLayeredHint')} icon={Images} id="layered" onClick={fire('studio:layered')} title={t('importLayered')} />
    </Flexbox>
  );
}
