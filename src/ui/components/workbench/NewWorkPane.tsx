import { Flexbox, Modal, Text } from '@lobehub/ui';
import { Images, RefreshCw, Upload, Wand2 } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { useState } from 'react';

import { t } from '../../i18n.ts';
import { useSnapshot } from '../../store.tsx';
import { PanelBlock } from '../PanelBlock.tsx';
import { Gate } from './Gate.tsx';
import type { Workbench } from './useWorkbench.ts';

const fire = (name: string) => () => window.dispatchEvent(new CustomEvent(name));

/** One way of starting a work: the whole card is the click target. */
function StartCard({ disabled, hint, icon: Icon, id, onClick, title }: { disabled?: boolean; hint: ReactNode; icon: ComponentType<{ size?: number }>; id: string; onClick: () => void; title: string }) {
  const go = () => { if (!disabled) onClick(); };
  return (
    <PanelBlock
      aria-disabled={disabled || undefined}
      clickable={!disabled}
      data-testid={`new-card-${id}`}
      gap={6}
      onClick={go}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }}
      padding={12}
      role={'button'}
      style={disabled ? { cursor: 'not-allowed', opacity: 0.5 } : { cursor: 'pointer' }}
      tabIndex={disabled ? -1 : 0}
    >
      <Flexbox align={'center'} gap={8} horizontal>
        <Icon size={14} />
        <Text weight={600}>{title}</Text>
      </Flexbox>
      <Text fontSize={12} type={'secondary'}>{hint}</Text>
    </PanelBlock>
  );
}

/** The “New” tab: every way of creating a work is a card. Importing a layered file needs no account, so it sits outside the sign-in gate. */
export function NewWorkPane({ wb }: { wb: Workbench }) {
  const hasModel = !!useSnapshot().model;
  const [confirming, setConfirming] = useState(false);
  const cards = (
    <>
      <StartCard hint={t('sw.aiBody')} icon={Wand2} id="generate" onClick={fire('studio:newwork')} title={t('sw.aiTitle')} />
      <StartCard hint={t('sw.byUploadHint')} icon={Upload} id="upload" onClick={fire('studio:upload')} title={t('sw.byUpload')} />
      <StartCard hint={t('sp.emptyBody')} icon={Images} id="gallery" onClick={fire('studio:gallery')} title={t('sp.pickArtwork')} />
    </>
  );
  return (
    <Flexbox data-testid="new-work-pane" gap={8}>
      {/* a usable account gets the cards directly; otherwise the gate explains why they are not there */}
      {wb.user && wb.ready && !wb.readOnly ? cards : <Gate wb={wb}>{cards}</Gate>}
      <StartCard disabled={!hasModel} hint={t('sw.byResplitHint')} icon={RefreshCw} id="resplit" onClick={() => setConfirming(true)} title={t('resplitCurrent')} />
      <StartCard hint={t('sw.byLayeredHint')} icon={Images} id="layered" onClick={fire('studio:layered')} title={t('importLayered')} />
      <Modal
        cancelText={t('art.cancel')}
        okText={t('resplit.ok')}
        onCancel={() => setConfirming(false)}
        onOk={() => { setConfirming(false); fire('studio:resplit')(); }}
        open={confirming}
        title={t('resplit.ask')}
        width={360}
      >
        <Text fontSize={13} type={'secondary'}>{t('resplit.warn')}</Text>
      </Modal>
    </Flexbox>
  );
}
