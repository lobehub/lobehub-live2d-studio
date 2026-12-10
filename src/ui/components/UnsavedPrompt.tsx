import { Button, Flexbox, Modal, Text } from '@lobehub/ui';
import { Download } from 'lucide-react';

import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';

/** Asked before a new picture or model replaces one that was never exported. */
export function UnsavedPrompt() {
  const studio = useStudio();
  const { confirmLoad } = useSnapshot();
  return (
    <Modal footer={null} onCancel={() => void studio.resolveLoad('cancel')} open={confirmLoad} title={t('unsaved.title')} width={440}>
      <Flexbox data-testid="unsaved-prompt" gap={16}>
        <Text type={'secondary'}>{t('unsaved.body')}</Text>
        <Flexbox gap={8}>
          <Button block icon={Download} id="unsaved-export" onClick={() => void studio.resolveLoad('export')} variant={'primary'}>
            {t('unsaved.export')}
          </Button>
          <Button block danger id="unsaved-discard" onClick={() => void studio.resolveLoad('discard')}>
            {t('unsaved.discard')}
          </Button>
          <Button block id="unsaved-cancel" onClick={() => void studio.resolveLoad('cancel')} variant={'text'}>
            {t('unsaved.cancel')}
          </Button>
        </Flexbox>
      </Flexbox>
    </Modal>
  );
}
