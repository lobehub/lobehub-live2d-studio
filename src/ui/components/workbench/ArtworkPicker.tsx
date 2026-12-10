import { Flexbox, Modal, Text } from '@lobehub/ui';
import { useEffect, useState } from 'react';

import { type Creation, listArtwork } from '../../../lib/lobehub.ts';
import { t } from '../../i18n.ts';
import { OriginBadge } from './CreationsPane.tsx';

const proxied = (url: string) => `/api/image?${new URLSearchParams({ url })}`;

/** The account's artwork as a two-column grid of square cards; clicking one hands it to `onPick`. */
export function ArtworkGrid({ onPick, refreshKey = 0 }: { onPick: (c: Creation) => void; refreshKey?: number }) {
  const [items, setItems] = useState<Creation[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setError('');
    listArtwork().then((r) => { setItems(r.items); setError(r.error); });
  }, [refreshKey]);
  if (items === null) return <Text fontSize={12} type={'secondary'}>{t('wb.loadingCreations')}</Text>;
  return (
    <Flexbox data-testid="artwork-grid" gap={8}>
      {error && <Text type={'danger'}>{error}</Text>}
      {!items.length && !error && <Text fontSize={12} type={'secondary'}>{t('wb.noCreations')}</Text>}
      <div style={{ display: 'grid', gap: 8, gridTemplateColumns: '1fr 1fr' }}>
        {items.map((c) => (
          <button
            data-artwork={c.batchId}
            key={`${c.origin}:${c.batchId}`}
            onClick={() => onPick(c)}
            style={{ aspectRatio: '1 / 1', background: '#fff', border: 0, borderRadius: 8, cursor: 'pointer', overflow: 'hidden', padding: 0, position: 'relative' }}
            title={c.description}
            type="button"
          >
            <img alt="" loading="lazy" src={proxied(c.thumbnailUrl)} style={{ height: '100%', objectFit: 'cover', objectPosition: 'top', width: '100%' }} />
            <OriginBadge origin={c.origin} />
          </button>
        ))}
      </div>
    </Flexbox>
  );
}

/** A dialog to choose one piece of artwork. */
export function ArtworkPickerModal({ onClose, onPick, open }: { onClose: () => void; onPick: (c: Creation) => void; open: boolean }) {
  return (
    <Modal footer={null} onCancel={onClose} open={open} title={t('pick.title')} width={420}>
      <ArtworkGrid onPick={(c) => { onClose(); onPick(c); }} />
    </Modal>
  );
}
