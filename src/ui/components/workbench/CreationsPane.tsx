import { Button, Flexbox, Text } from '@lobehub/ui';
import { Download, ScanFace, Trash2, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { type Creation, deleteCreation, listCreations } from '../../../lib/lobehub.ts';
import { t } from '../../i18n.ts';
import { PanelBlock } from '../PanelBlock.tsx';
import { Gate } from './Gate.tsx';
import type { Workbench } from './useWorkbench.ts';

const proxied = (url: string) => `/api/image?${new URLSearchParams({ url })}`;

function timeAgo(ts: number): string {
  const minutes = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (minutes < 1) return t('wb.justNow');
  if (minutes < 60) return t('wb.minutesAgo').replace('{n}', String(minutes));
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('wb.hoursAgo').replace('{n}', String(hours));
  return t('wb.daysAgo').replace('{n}', String(Math.floor(hours / 24)));
}

/** What the signed-in account has already generated here: LobeHub's own history, filtered to this studio's prototypes. */
function Creations({ onAiSplit, onRig, refreshKey }: { onAiSplit: (c: Creation) => void; onRig: (c: Creation) => void; refreshKey: number }) {
  const [items, setItems] = useState<Creation[] | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);

  const load = useCallback(() => {
    setError('');
    listCreations().then(setItems, (e: Error) => { setError(e.message); setItems([]); });
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  if (items === null) return <Text fontSize={12} type={'secondary'}>{t('wb.loadingCreations')}</Text>;
  return (
    <Flexbox data-testid="creations" gap={10}>
      {error && <Text type={'danger'}>{error}</Text>}
      {!items.length && !error && <Text fontSize={12} type={'secondary'}>{t('wb.noCreations')}</Text>}
      {items.map((c) => (
        <PanelBlock data-creation={c.batchId} gap={8} key={c.batchId} padding={8}>
          <img alt="" loading="lazy" src={proxied(c.thumbnailUrl)} style={{ aspectRatio: '3 / 4', borderRadius: 6, objectFit: 'contain', width: '100%' }} />
          <Text ellipsis={{ rows: 2 }} fontSize={12} title={c.description}>{c.description}</Text>
          <Text fontSize={12} type={'secondary'}>{timeAgo(c.createdAt)}</Text>
          <Flexbox gap={4} horizontal>
            <Button icon={Wand2} onClick={() => onAiSplit(c)} size={'small'} style={{ flex: 1 }} variant={'primary'}>{t('split.short')}</Button>
            <Button icon={ScanFace} onClick={() => onRig(c)} size={'small'} title={t('wb.useThis')} />
            <Button href={proxied(c.url)} icon={Download} size={'small'} target="_blank" title={t('wb.download')} />
            {confirming === c.batchId ? (
              <Button danger onClick={async () => { await deleteCreation(c.batchId).catch(() => undefined); setConfirming(null); load(); }} size={'small'}>{t('wb.confirmDelete')}</Button>
            ) : (
              <Button icon={Trash2} onClick={() => setConfirming(c.batchId)} size={'small'} title={t('wb.delete')} />
            )}
          </Flexbox>
        </PanelBlock>
      ))}
    </Flexbox>
  );
}

export function CreationsPane({ onAiSplit, wb }: { onAiSplit: (url: string) => void; wb: Workbench }) {
  return (
    <Gate wb={wb}>
      <Creations onAiSplit={(c) => !wb.readOnly && onAiSplit(c.url)} onRig={(c) => void wb.rig(c)} refreshKey={wb.refreshKey} />
    </Gate>
  );
}
