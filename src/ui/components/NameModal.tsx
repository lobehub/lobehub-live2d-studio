import { Button, Flexbox, Input, Modal } from '@lobehub/ui';
import { useEffect, useState } from 'react';

import { t } from '../i18n.ts';

/** Asks for a name (a project's name when saving or renaming). */
export function NameModal({ busy, initial, onClose, onOk, open, title }: { busy?: boolean; initial: string; onClose: () => void; onOk: (name: string) => void; open: boolean; title: string }) {
  const [name, setName] = useState(initial);
  useEffect(() => { if (open) setName(initial); }, [open, initial]);
  const ok = () => { const n = name.trim(); if (n && !busy) onOk(n); };
  return (
    <Modal footer={null} onCancel={onClose} open={open} title={title} width={380}>
      <Flexbox gap={12}>
        <Input autoFocus data-testid="name-input" maxLength={80} onChange={(e) => setName(e.target.value)} onPressEnter={ok} placeholder={t('proj.namePlaceholder')} value={name} />
        <Button block disabled={!name.trim()} id="name-ok" loading={busy} onClick={ok} variant={'primary'}>{t('proj.ok')}</Button>
      </Flexbox>
    </Modal>
  );
}
