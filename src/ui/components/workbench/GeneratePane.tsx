import { Block, Button, Flexbox, Segmented, Tag, Text, TextArea } from '@lobehub/ui';
import { Download, ImagePlus, RefreshCw, ScanFace, Sparkles, Wand2, X } from 'lucide-react';
import { useState } from 'react';

import { fetchGalleryBlob } from '../../../lib/gallery.ts';
import { DEFAULT_MODEL } from '../../../lib/lobehub.ts';
import { formatCredits, formatUsd } from '../../../lib/imageCost.ts';
import { t } from '../../i18n.ts';
import { ArtworkPickerModal } from './ArtworkPicker.tsx';
import { Gate } from './Gate.tsx';
import type { Workbench } from './useWorkbench.ts';

const proxied = (url: string) => `/api/image?${new URLSearchParams({ url })}`;

export function GeneratePane({ onAiSplit, wb }: { onAiSplit: (url: string) => void; wb: Workbench }) {
  const [picking, setPicking] = useState(false);
  const { busy, creditsPerImage, readOnly, description, error, image, phase, quality, ratio, status } = wb;
  return (
    <Gate wb={wb}>
      <Flexbox gap={6}>
        <Text weight={600}>{t('wb.prompt')}</Text>
        <TextArea autoSize={{ maxRows: 8, minRows: 4 }} id="wb-prompt" onChange={(e) => wb.setDescription(e.target.value)} value={description} />
        <Text fontSize={12} type={'secondary'}>{t('wb.promptHint')}</Text>
      </Flexbox>
      <Flexbox data-testid="wb-reference" gap={6}>
        <Text fontSize={12} type={'secondary'}>{t('wb.reference')}</Text>
        {wb.reference ? (
          <Flexbox align={'center'} gap={8} horizontal>
            <img alt="" data-testid="wb-reference-preview" src={wb.reference.preview} style={{ borderRadius: 6, height: 64, objectFit: 'cover', width: 64 }} />
            <Segmented
              onChange={(v) => wb.setReferenceMode(v as 'style' | 'character')}
              options={[{ label: t('wb.reference.style'), value: 'style' }, { label: t('wb.reference.character'), value: 'character' }]}
              size={'small'}
              value={wb.referenceMode}
            />
            <Button icon={X} onClick={() => void wb.setReference(null)} size={'small'} title={t('wb.reference.remove')} variant={'text'} />
          </Flexbox>
        ) : (
          <Button block icon={ImagePlus} id="wb-reference-pick" onClick={() => setPicking(true)} size={'small'}>{t('wb.reference.pick')}</Button>
        )}
        {wb.reference && <Text fontSize={12} type={'secondary'}>{t(`wb.reference.${wb.referenceMode}.hint`)}</Text>}
        {wb.referenceError && <Text fontSize={12} type={'danger'}>{wb.referenceError}</Text>}
        <ArtworkPickerModal onClose={() => setPicking(false)} onPick={(c) => void fetchGalleryBlob(c.id).then((b) => wb.setReference(b))} open={picking} />
      </Flexbox>
      <Flexbox gap={4}>
        <Text fontSize={12} type={'secondary'}>{t('wb.ratio')}</Text>
        <Segmented block onChange={(v) => wb.setRatio(v as string)} options={['3:4', '2:3', '1:1']} size={'small'} value={ratio} />
      </Flexbox>
      <Flexbox gap={4}>
        <Text fontSize={12} type={'secondary'}>{t('wb.quality')}</Text>
        <Segmented block onChange={(v) => wb.setQuality(v as '1K' | '2K')} options={['1K', '2K']} size={'small'} value={quality} />
      </Flexbox>
      <Flexbox align={'center'} gap={8} horizontal justify={'space-between'}>
        <Text fontSize={12} type={'secondary'}>{t('wb.model')}</Text>
        <Tag data-model={DEFAULT_MODEL.model} icon={<Sparkles size={12} />}>Nano Banana 3</Tag>
      </Flexbox>
      <Button block disabled={!description.trim() || busy || !!readOnly} icon={image ? RefreshCw : Sparkles} id="wb-generate" loading={phase === 'generating'} onClick={() => void wb.run()} variant={'primary'}>
        {phase === 'generating' ? t('wb.generating') : image ? t('wb.regenerate') : t('wb.generate')}
      </Button>
      <Text data-testid="wb-credit" fontSize={12} type={'secondary'}>{creditsPerImage === undefined ? t('wb.credit') : t('wb.creditEstimate').replace('{usd}', formatUsd(creditsPerImage)).replace('{n}', formatCredits(creditsPerImage))}</Text>
      {phase === 'generating' && status && <Text className="mono" fontSize={12} type={'secondary'}>{status}</Text>}
      {phase === 'error' && <Text data-testid="wb-error" type={'danger'}>{error}</Text>}
      <Block gap={10} padding={10} variant={'filled'}>
        <Text fontSize={12} type={'secondary'} weight={600}>{t('wb.result')}</Text>
        {image ? (
          <Flexbox gap={10}>
            <img alt="" data-testid="wb-image" src={proxied(image.url)} style={{ borderRadius: 8, maxHeight: 360, objectFit: 'contain', width: '100%' }} />
            <Button block disabled={busy || !!readOnly} icon={Wand2} id="wb-ai-split" onClick={() => onAiSplit(image.url)} variant={'primary'}>
              {t('split.open')}
            </Button>
            <Button block disabled={busy} icon={ScanFace} id="wb-use" loading={phase === 'loading'} onClick={() => void wb.rig(image)} size={'small'} variant={'text'}>
              {t('wb.useThis')}
            </Button>
            <Button block href={proxied(image.url)} icon={Download} target="_blank">
              {t('wb.download')}
            </Button>
          </Flexbox>
        ) : (
          <Text fontSize={12} type={'secondary'}>{t('wb.empty')}</Text>
        )}
      </Block>
    </Gate>
  );
}
