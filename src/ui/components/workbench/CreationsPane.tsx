import { Button, DropdownMenu, Flexbox, Segmented, Text } from '@lobehub/ui';
import { Download, ImagePlus, MoreHorizontal, ScanFace, Trash2, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { type Creation, deleteCreation, listArtwork, uploadArtwork } from '../../../lib/lobehub.ts';
import { t } from '../../i18n.ts';
import { shrinkForUpload } from '../../refImage.ts';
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

/** A small label saying where a picture came from. */
export function OriginBadge({ origin }: { origin: Creation['origin'] }) {
  return (
    <span
      data-origin={origin}
      style={{ background: origin === 'uploaded' ? 'rgba(22,119,255,.9)' : 'rgba(0,0,0,.55)', borderRadius: 4, color: '#fff', fontSize: 11, left: 4, lineHeight: 1, padding: '3px 6px', position: 'absolute', top: 4 }}
    >
      {t(`origin.${origin}`)}
    </span>
  );
}

type Filter = 'all' | Creation['origin'];

/** The account's artwork: pictures generated here and pictures uploaded by the person, told apart and filterable. */
function Artwork({ onAiSplit, onRig, refreshKey }: { onAiSplit: (c: Creation) => void; onRig: (c: Creation) => void; refreshKey: number }) {
  const [items, setItems] = useState<Creation[] | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    setError('');
    listArtwork().then((r) => { setItems(r.items); setError(r.error); });
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  const upload = async (file: File) => {
    setUploading(true);
    setUploadError('');
    try {
      await uploadArtwork(await shrinkForUpload(file), file.name);
      load();
    } catch (e) {
      setUploadError((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  if (items === null) return <Text fontSize={12} type={'secondary'}>{t('wb.loadingCreations')}</Text>;
  const shown = items.filter((c) => filter === 'all' || c.origin === filter);
  const bar = { background: 'rgba(0,0,0,.55)', borderRadius: 6, color: '#fff' } as const;
  return (
    <Flexbox data-testid="creations" gap={10}>
      <Flexbox align={'center'} gap={8} horizontal>
        <Segmented
          onChange={(v) => setFilter(v as Filter)}
          options={[{ label: t('origin.all'), value: 'all' }, { label: t('origin.generated'), value: 'generated' }, { label: t('origin.uploaded'), value: 'uploaded' }]}
          size={'small'}
          style={{ flex: 1 }}
          value={filter}
        />
        <Button icon={ImagePlus} id="art-upload" loading={uploading} onClick={() => fileRef.current?.click()} size={'small'}>{t('art.upload')}</Button>
        <input accept="image/png,image/jpeg,image/webp" hidden id="art-upload-input" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ''; }} ref={fileRef} type="file" />
      </Flexbox>
      {uploadError && <Text fontSize={12} type={'danger'}>{uploadError}</Text>}
      {error && <Text type={'danger'}>{error}</Text>}
      {!shown.length && !error && <Text fontSize={12} type={'secondary'}>{filter === 'uploaded' ? t('art.noUploads') : t('wb.noCreations')}</Text>}
      <div style={{ display: 'grid', gap: 8, gridTemplateColumns: '1fr 1fr' }}>
        {shown.map((c) => (
          <div data-creation={c.batchId} data-origin={c.origin} key={`${c.origin}:${c.batchId}`} style={{ aspectRatio: '1 / 1', background: '#fff', borderRadius: 8, overflow: 'hidden', position: 'relative' }} title={`${c.description}\n${timeAgo(c.createdAt)}`}>
            <img alt="" loading="lazy" src={proxied(c.thumbnailUrl)} style={{ height: '100%', objectFit: 'cover', objectPosition: 'top', width: '100%' }} />
            <OriginBadge origin={c.origin} />
            <Flexbox gap={4} horizontal style={{ bottom: 4, left: 4, position: 'absolute', right: 4 }}>
              <Button icon={Wand2} onClick={() => onAiSplit(c)} size={'small'} style={{ ...bar, flex: 1, minWidth: 0 }} title={t('split.open')} variant={'text'}>
                {t('tab.split')}
              </Button>
              <DropdownMenu
                items={[
                  { icon: ScanFace, key: 'quick', label: t('wb.useThis'), onClick: () => onRig(c) },
                  { icon: Download, key: 'download', label: t('wb.download'), onClick: () => { window.open(proxied(c.url), '_blank', 'noopener'); } },
                  { type: 'divider' },
                  { danger: true, icon: Trash2, key: 'delete', label: t('wb.delete'), onClick: () => setConfirming(`${c.origin}:${c.batchId}`) },
                ]}
                placement={'topRight'}
              >
                <Button aria-label={t('art.more')} data-testid={`more-${c.batchId}`} icon={MoreHorizontal} size={'small'} style={bar} variant={'text'} />
              </DropdownMenu>
            </Flexbox>
            {confirming === `${c.origin}:${c.batchId}` && (
              <Flexbox align={'center'} data-testid="confirm-delete" gap={8} justify={'center'} style={{ background: 'rgba(0,0,0,.65)', inset: 0, position: 'absolute' }}>
                <Text style={{ color: '#fff' }}>{t('art.deleteAsk')}</Text>
                <Flexbox gap={6} horizontal>
                  <Button onClick={() => setConfirming(null)} size={'small'}>{t('art.cancel')}</Button>
                  <Button danger onClick={async () => { await deleteCreation(c).catch(() => undefined); setConfirming(null); load(); }} size={'small'} variant={'primary'}>{t('wb.confirmDelete')}</Button>
                </Flexbox>
              </Flexbox>
            )}
          </div>
        ))}
      </div>
    </Flexbox>
  );
}

export function CreationsPane({ onAiSplit, wb }: { onAiSplit: (url: string) => void; wb: Workbench }) {
  return (
    <Gate wb={wb}>
      <Artwork onAiSplit={(c) => !wb.readOnly && onAiSplit(c.url)} onRig={(c) => void wb.rig(c)} refreshKey={wb.refreshKey} />
    </Gate>
  );
}
