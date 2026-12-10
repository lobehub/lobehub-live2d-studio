import { Button, Flexbox, Input, Modal, Text } from '@lobehub/ui';
import { useEffect, useState } from 'react';

import { t } from '../i18n.ts';

/** Asks for a name (a project's name when saving or renaming) and, when asked to, a short note about this version. */
export function NameModal({ busy, initial, initialNote = '', note, onClose, onOk, open, title }: { busy?: boolean; initial: string; initialNote?: string; note?: boolean; onClose: () => void; onOk: (name: string, note: string) => void; open: boolean; title: string }) {
  const [name, setName] = useState(initial);
  const [text, setText] = useState(initialNote);
  useEffect(() => { if (open) { setName(initial); setText(initialNote); } }, [open, initial, initialNote]);
  const ok = () => { const n = name.trim(); if (n && !busy) onOk(n, text.trim()); };
  return (
    <Modal footer={null} onCancel={onClose} open={open} title={title} width={380}>
      <Flexbox gap={12}>
        <Input autoFocus data-testid="name-input" maxLength={80} onChange={(e) => setName(e.target.value)} onPressEnter={ok} placeholder={t('proj.namePlaceholder')} value={name} />
        {note && (
          <Flexbox gap={4}>
            <Text fontSize={12} type={'secondary'}>{t('ver.noteLabel')}</Text>
            <Input data-testid="note-input" maxLength={200} onChange={(e) => setText(e.target.value)} onPressEnter={ok} placeholder={t('ver.notePlaceholder')} value={text} />
          </Flexbox>
        )}
        <Button block disabled={!name.trim()} id="name-ok" loading={busy} onClick={ok} variant={'primary'}>{t('proj.ok')}</Button>
      </Flexbox>
    </Modal>
  );
}
