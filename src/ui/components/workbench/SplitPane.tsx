import { Button, Flexbox, Segmented, Tag, Text, TextArea } from '@lobehub/ui';
import { AlertTriangle, Check, Clock, ImagePlus, Loader2, Pencil, RefreshCw, Sparkles, Square, Wand2, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { formatCredits, formatUsd, imageCredits } from '../../../lib/imageCost.ts';
import type { GalleryItem } from '../../../lib/gallery.ts';
import { listSplitRecords, type SplitRecord } from '../../../lib/lobehub.ts';
import { layerResolution, TIERS, tierImages } from '../../../lib/splitPlan.ts';
import { t } from '../../i18n.ts';
import type { SplitLayerState, SplitSession } from '../../splitSession.ts';
import { PanelBlock } from '../PanelBlock.tsx';
import { ArtworkGrid } from './ArtworkPicker.tsx';
import { Gate } from './Gate.tsx';
import type { Workbench } from './useWorkbench.ts';

const GROUPS: { id: 'body' | 'extra' | 'eyes' | 'face'; match: (id: string) => boolean }[] = [
  { id: 'body', match: (id) => ['back_hair', 'front_hair', 'body', 'arm_l', 'arm_r'].includes(id) },
  { id: 'extra', match: (id) => id.startsWith('acc_') },
  { id: 'face', match: (id) => id === 'face' || id.startsWith('mouth') },
  { id: 'eyes', match: (id) => id.startsWith('eye') },
];

const checker = 'repeating-conic-gradient(rgba(128,128,128,.25) 0% 25%, transparent 0% 50%) 50% / 10px 10px';

function Row({ layer, perImage, readOnly, session }: { layer: SplitLayerState; perImage: number | undefined; readOnly: boolean; session: SplitSession }) {
  const [editing, setEditing] = useState(false);
  const queued = layer.status === 'queued';
  const running = layer.status === 'running' || queued;
  return (
    <Flexbox data-layer={layer.id} data-status={layer.status} gap={6}>
      <Flexbox align={'center'} gap={8} horizontal>
        <div style={{ background: checker, borderRadius: 6, flex: 'none', height: 40, overflow: 'hidden', width: 40 }}>
          {layer.thumb && <img alt="" src={layer.thumb} style={{ height: '100%', objectFit: 'contain', width: '100%' }} />}
        </div>
        <Flexbox flex={1} style={{ minWidth: 0 }}>
          <Text ellipsis fontSize={13} weight={500}>{layer.label ?? t(`layer.${layer.id}`)}</Text>
          <Flexbox align={'center'} gap={4} horizontal>
            {queued ? <Clock size={12} /> : running ? <Loader2 className="spin" size={12} /> : layer.status === 'done' ? <Check size={12} /> : layer.status === 'error' ? <AlertTriangle size={12} /> : null}
            <Text fontSize={12} type={layer.status === 'error' ? 'danger' : 'secondary'}>{t(`sp.status.${layer.status}`)}</Text>
            {layer.edited && <Tag size={'small'}>{t('sp.edited')}</Tag>}
          </Flexbox>
        </Flexbox>
        <Button disabled={running || readOnly} icon={Pencil} onClick={() => setEditing((v) => !v)} size={'small'} title={t('sp.edit')} variant={editing ? 'secondary' : 'text'} />
        <Button
          data-testid={`regen-${layer.id}`}
          disabled={running || readOnly}
          icon={layer.status === 'idle' ? Sparkles : RefreshCw}
          onClick={() => session.regenerate(layer.id)}
          size={'small'}
          title={perImage === undefined ? t('sp.regenNoPrice') : t('sp.regen').replace('{usd}', formatUsd(perImage))}
          variant={'text'}
        />
      </Flexbox>
      {layer.warn && <Text data-testid={`warn-${layer.id}`} fontSize={12} type={'warning'}>{t(`sp.warn.${layer.warn}`)}</Text>}
      {layer.error && !running && <Text fontSize={12} type={'danger'}>{layer.error}</Text>}
      {editing && (
        <Flexbox gap={6}>
          <TextArea autoSize={{ maxRows: 8, minRows: 3 }} onChange={(e) => session.setPrompt(layer.id, e.target.value)} value={layer.prompt} />
          <Text fontSize={12} type={'secondary'}>{t('sp.promptHelp')}</Text>
          {layer.edited && <Button onClick={() => session.resetPrompt(layer.id)} size={'small'} variant={'text'}>{t('sp.reset')}</Button>}
        </Flexbox>
      )}
    </Flexbox>
  );
}

/**
 * A split in progress, kept open: every layer with its state, a preview that follows the stage, and a way to draw any of them again
 * with an edited prompt. Whatever is drawn is on the stage at once, so the result can be judged while it is being made.
 */
export function SplitPane({ onPick, onPickLocal, onPickArtwork, onRestore, onClose, session, wb }: { onClose: () => void; onPick: () => void; onPickLocal: () => void; onPickArtwork: (item: GalleryItem) => void; onRestore: (r: SplitRecord) => void; session: SplitSession | null; wb: Workbench }) {
  return (
    <>
    <Gate wb={wb}>
      {session ? <Body onClose={onClose} session={session} wb={wb} /> : (
        <Flexbox data-testid="split-empty" gap={10}>
          <Text weight={600}>{t('sp.pickArtwork')}</Text>
          <Text fontSize={12} type={'secondary'}>{t('sp.emptyBody')}</Text>
          <ArtworkGrid onPick={onPickArtwork} refreshKey={wb.refreshKey} />
          <Button block icon={Wand2} onClick={onPick} size={'small'}>{t('sp.uploadOwn')}</Button>
          <RecentSplits onRestore={onRestore} refreshKey={wb.refreshKey} />
        </Flexbox>
      )}
    </Gate>
    {/* the local quick split needs no account, so it sits outside the sign-in gate */}
    {!session && <Button block data-testid="split-local" icon={ImagePlus} onClick={onPickLocal} size={'small'}>{t('upload')}</Button>}
    </>
  );
}

function Body({ onClose, session, wb }: { onClose: () => void; session: SplitSession; wb: Workbench }) {
  const snap = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const readOnly = !!wb.readOnly;
  const priceOf = (id: string) => imageCredits(wb.pricing, { inputImages: 1, resolution: layerResolution(id) });
  const pending = snap.layers.filter((l) => l.status === 'idle' || l.status === 'error').length;
  const todo = snap.layers.filter((l) => l.status !== 'done').length;
  const running = snap.layers.filter((l) => l.status === 'running' || l.status === 'queued').length;
  const doneCount = snap.layers.filter((l) => l.status === 'done').length;
  const tier = TIERS.find((x) => x.id === snap.tierId)!;
  const todoIds = snap.layers.filter((l) => l.status !== 'done').map((l) => l.id);
  const prices = todoIds.map(priceOf);
  const cost = prices.some((x) => x === undefined) ? undefined : prices.reduce<number>((a, b) => a + (b ?? 0), 0);

  return (
    <Flexbox data-testid="split-session" gap={12}>
      <Flexbox align={'center'} gap={10} horizontal>
        <img alt="" src={snap.sourceUrl} style={{ borderRadius: 6, height: 56, objectFit: 'contain', width: 42 }} />
        <Flexbox flex={1} style={{ minWidth: 0 }}>
          <Text ellipsis weight={600}>{snap.name}</Text>
          <Text fontSize={12} type={'secondary'}>{t('sp.live')}</Text>
        </Flexbox>
        <Button icon={X} onClick={onClose} size={'small'} title={t('sp.close')} variant={'text'} />
      </Flexbox>

      {snap.phase === 'preparing' && <Text type={'secondary'}>{t('sp.preparing')}</Text>}
      {snap.phase === 'error' && <Text data-testid="split-error" type={'danger'}>{snap.error === 'noForeground' ? t('noForeground') : snap.error}</Text>}

      {snap.phase === 'ready' && (
        <>
          <Flexbox gap={4}>
            <Text fontSize={12} type={'secondary'}>{t('sp.tier')}</Text>
            <Segmented
              block
              data-testid="split-tier"
              onChange={(v) => session.setTier(v as 'basic' | 'standard' | 'fine' | 'ultra')}
              options={TIERS.map((x) => ({ disabled: !x.available, label: `${t(`split.tier.${x.id}`).replace(/（.*）/, '')} · ${tierImages(x)}`, value: x.id }))}
              size={'small'}
              value={snap.tierId}
            />
            <Text fontSize={12} type={'secondary'}>{t(`split.tier.${tier.id}.body`)}</Text>
            {tier.id === 'ultra' && (snap.detecting || snap.extras.length > 0) && (
              <Flexbox data-testid="split-extras" gap={4}>
                <Text fontSize={12} weight={600}>{t('sp.extras')}</Text>
                {snap.detecting && <Text fontSize={12} type={'secondary'}>{t('sp.detecting')}</Text>}
                {snap.extras.map((e) => (
                  <label key={e.id} style={{ alignItems: 'center', cursor: readOnly ? 'default' : 'pointer', display: 'flex', fontSize: 13, gap: 6 }}>
                    <input checked={e.checked} disabled={readOnly} onChange={() => session.toggleExtra(e.id)} type="checkbox" />
                    {e.nameZh || e.name}
                  </label>
                ))}
              </Flexbox>
            )}
          </Flexbox>

          <PanelBlock gap={6} padding={10}>
            <Text data-testid="split-cost" fontSize={12}>
              {todo === 0
                ? t('sp.allDone')
                : cost === undefined
                  ? t('sp.pendingNoPrice').replace('{n}', String(todo))
                  : t('sp.pending').replace('{n}', String(todo)).replace('{usd}', formatUsd(cost)).replace('{credits}', formatCredits(cost))}
            </Text>
            {running > 0 && (
              <Button block data-testid="split-stop" icon={Square} onClick={() => session.stop()}>{t('sp.stop')}</Button>
            )}
            <Button block disabled={pending === 0 || readOnly} icon={Sparkles} id="split-run" loading={running > 0} onClick={() => session.run()} variant={'primary'}>
              {running > 0 ? t('sp.running').replace('{done}', String(doneCount)).replace('{total}', String(snap.layers.length)) : t('sp.run').replace('{n}', String(pending))}
            </Button>
          </PanelBlock>

          {GROUPS.map((g) => {
            const layers = snap.layers.filter((l) => g.match(l.id));
            if (!layers.length) return null;
            return (
              <Flexbox gap={8} key={g.id}>
                <Text fontSize={12} type={'secondary'} weight={600}>{t(`sp.group.${g.id}`)}</Text>
                {layers.map((l) => <Row key={l.id} layer={l} perImage={priceOf(l.id)} readOnly={readOnly} session={session} />)}
              </Flexbox>
            );
          })}
          <Text fontSize={12} type={'secondary'}>{t('sp.note')}</Text>
        </>
      )}
    </Flexbox>
  );
}

function ago(ts: number): string {
  const m = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (m < 1) return t('wb.justNow');
  if (m < 60) return t('wb.minutesAgo').replace('{n}', String(m));
  const h = Math.floor(m / 60);
  return h < 24 ? t('wb.hoursAgo').replace('{n}', String(h)) : t('wb.daysAgo').replace('{n}', String(Math.floor(h / 24)));
}

/** Splits made before, found again in the account's generation history, so closing the page does not lose them. */
function RecentSplits({ onRestore, refreshKey }: { onRestore: (r: SplitRecord) => void; refreshKey: number }) {
  const [records, setRecords] = useState<SplitRecord[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    listSplitRecords().then((r) => setRecords(r.filter((x) => x.reference)), (e: Error) => { setError(e.message); setRecords([]); });
  }, [refreshKey]);
  if (records === null) return <Text fontSize={12} type={'secondary'}>{t('sp.recentLoading')}</Text>;
  if (!records.length && !error) return null;
  return (
    <Flexbox data-testid="recent-splits" gap={6}>
      <Text fontSize={12} type={'secondary'} weight={600}>{t('sp.recent')}</Text>
      {error && <Text fontSize={12} type={'danger'}>{error}</Text>}
      {records.map((r) => (
        <PanelBlock gap={6} key={r.topicId} padding={8}>
          <Flexbox align={'center'} gap={8} horizontal>
            <Flexbox flex={1} style={{ minWidth: 0 }}>
              <Text fontSize={13} weight={500}>{t('sp.recentLayers').replace('{n}', String(r.layers.length))}</Text>
              <Text fontSize={12} type={'secondary'}>{ago(r.createdAt)}</Text>
            </Flexbox>
            <Button data-testid={`restore-${r.topicId}`} onClick={() => onRestore(r)} size={'small'} variant={'primary'}>{t('sp.restore')}</Button>
          </Flexbox>
        </PanelBlock>
      ))}
    </Flexbox>
  );
}
