import { Block, Button, Flexbox, Modal, Tag, Text } from '@lobehub/ui';
import { Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { formatCredits, formatUsd } from '../../../lib/imageCost.ts';
import { type Tier, TIERS, tierCredits, tierImages } from '../../../lib/splitPlan.ts';
import { t } from '../../i18n.ts';
import { type LayerCache, runNbSplit, type SplitProgress } from '../../nbSplit.ts';
import { useStudio } from '../../store.tsx';
import { Gate } from './Gate.tsx';
import type { Workbench } from './useWorkbench.ts';

type Phase = 'idle' | 'running' | 'error';

/** Picks how detailed the Nano Banana 3 split is, shows what it will cost before anything is spent, then runs it. */
export function AiSplitModal({ onClose, source, wb }: { onClose: () => void; source: Blob | null; wb: Workbench }) {
  const studio = useStudio();
  const [tier, setTier] = useState<Tier>(TIERS[0]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<SplitProgress | null>(null);
  const [error, setError] = useState('');
  const cache = useRef<LayerCache>(new Map());
  const abort = useRef<AbortController | null>(null);
  const preview = useMemo(() => (source ? URL.createObjectURL(source) : null), [source]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  // a different picture starts from nothing: layers drawn for the previous one are not reused
  useEffect(() => { cache.current = new Map(); setPhase('idle'); setProgress(null); setError(''); }, [source]);

  const credits = tierCredits(tier, wb.pricing, '2K');
  const images = tierImages(tier);
  const remaining = images - tier.layers.filter((id) => cache.current.has(id)).length;
  const running = phase === 'running';

  const close = () => { abort.current?.abort(); onClose(); };
  const start = async () => {
    if (!source) return;
    abort.current?.abort();
    const ctl = (abort.current = new AbortController());
    setPhase('running');
    setError('');
    try {
      const split = await runNbSplit({ cache: cache.current, onProgress: setProgress, signal: ctl.signal, source, tier });
      onClose();
      await studio.loadSplit(split);
    } catch (e) {
      if ((e as Error).name === 'AbortError') { setPhase('idle'); return; }
      setError((e as Error).message);
      setPhase('error');
    }
  };

  return (
    <Modal footer={null} onCancel={close} open={source !== null} title={t('split.title')} width={480}>
      <Gate wb={wb}>
        <Flexbox data-testid="ai-split" gap={12}>
          {preview && <img alt="" src={preview} style={{ alignSelf: 'center', borderRadius: 8, maxHeight: 200, objectFit: 'contain' }} />}
          <Text fontSize={12} type={'secondary'}>{t('split.intro')}</Text>
          <Flexbox gap={8}>
            {TIERS.map((item) => (
              <Block clickable={item.available && !running} data-tier={item.id} gap={4} key={item.id} onClick={() => item.available && !running && setTier(item)} padding={10} style={{ opacity: item.available ? 1 : 0.55, outline: item.id === tier.id ? '2px solid var(--ant-color-primary, #1677ff)' : undefined }} variant={'outlined'}>
                <Flexbox align={'center'} gap={8} horizontal>
                  <Text weight={600}>{t(`split.tier.${item.id}`)}</Text>
                  {!item.available && <Tag>{t('split.soon')}</Tag>}
                </Flexbox>
                <Text fontSize={12} type={'secondary'}>{t(`split.tier.${item.id}.body`)}</Text>
              </Block>
            ))}
          </Flexbox>
          <Text data-testid="ai-split-cost" fontSize={12}>
            {credits === undefined
              ? t('split.costUnknown').replace('{n}', String(images))
              : t('split.cost').replace('{n}', String(images)).replace('{usd}', formatUsd(credits)).replace('{credits}', formatCredits(credits))}
          </Text>
          {running && progress && (
            <Text className="mono" data-testid="ai-split-progress" fontSize={12} type={'secondary'}>
              {t('split.progress').replace('{done}', String(progress.done)).replace('{total}', String(progress.total))}
            </Text>
          )}
          {phase === 'error' && <Text data-testid="ai-split-error" type={'danger'}>{error}</Text>}
          <Button block disabled={!source || running || !!wb.readOnly} icon={Sparkles} id="ai-split-start" loading={running} onClick={() => void start()} variant={'primary'}>
            {running ? t('split.running') : phase === 'error' && remaining < images ? t('split.retry').replace('{n}', String(remaining)) : t('split.start')}
          </Button>
          <Text fontSize={12} type={'secondary'}>{t('split.note')}</Text>
        </Flexbox>
      </Gate>
    </Modal>
  );
}
