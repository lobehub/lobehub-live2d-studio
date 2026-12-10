import { Button, Flexbox, Text } from '@lobehub/ui';
import { Download, ScanFace, Trash2, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { type Creation, deleteCreation, listCreations } from '../../../lib/lobehub.ts';
import { t } from '../../i18n.ts';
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
      <div style={{ display: 'grid', gap: 8, gridTemplateColumns: '1fr 1fr' }}>
        {items.map((c) => {
          const bar = { background: 'rgba(0,0,0,.55)', borderRadius: 6 } as const;
          return (
            <div data-creation={c.batchId} key={c.batchId} style={{ aspectRatio: '1 / 1', background: '#fff', borderRadius: 8, overflow: 'hidden', position: 'relative' }} title={`${c.description}\n${timeAgo(c.createdAt)}`}>
              <img alt="" loading="lazy" src={proxied(c.thumbnailUrl)} style={{ height: '100%', objectFit: 'cover', objectPosition: 'top', width: '100%' }} />
              <Flexbox gap={4} horizontal style={{ bottom: 4, left: 4, position: 'absolute', right: 4 }}>
                <Button icon={Wand2} onClick={() => onAiSplit(c)} size={'small'} style={{ ...bar, color: '#fff', flex: 1, minWidth: 0 }} title={t('split.open')} variant={'text'} />
                <Button icon={ScanFace} onClick={() => onRig(c)} size={'small'} style={{ ...bar, color: '#fff' }} title={t('wb.useThis')} variant={'text'} />
                <Button href={proxied(c.url)} icon={Download} size={'small'} style={{ ...bar, color: '#fff' }} target="_blank" title={t('wb.download')} variant={'text'} />
                {confirming === c.batchId ? (
                  <Button danger onClick={async () => { await deleteCreation(c.batchId).catch(() => undefined); setConfirming(null); load(); }} size={'small'}>{t('wb.confirmDelete')}</Button>
                ) : (
                  <Button icon={Trash2} onClick={() => setConfirming(c.batchId)} size={'small'} style={{ ...bar, color: '#fff' }} title={t('wb.delete')} variant={'text'} />
                )}
              </Flexbox>
            </div>
          );
        })}
      </div>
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
