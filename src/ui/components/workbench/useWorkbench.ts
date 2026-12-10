import { useCallback, useEffect, useRef, useState } from 'react';

import {
  buildPrototypePrompt,
  fetchGeneratedBlob,
  fetchImagePricing,
  generateImage,
  type GeneratedImage,
  NotSignedInError,
} from '../../../lib/lobehub.ts';
import { imageCredits, type ModelPricing } from '../../../lib/imageCost.ts';
import { useAccount } from '../../account.tsx';
import { t } from '../../i18n.ts';
import { useSnapshot, useStudio } from '../../store.tsx';

export type Phase = 'idle' | 'generating' | 'loading' | 'error';

/** Everything the generate / creations / ideas tabs share: the LobeHub session, the prompt, and the running generation. */
export function useWorkbench(active: boolean) {
  const studio = useStudio();
  const { lang } = useSnapshot();
  const account = useAccount();
  const { readOnly, ready, session, user } = account;
  const [description, setDescription] = useState(t('wb.promptDefault'));
  const [ratio, setRatio] = useState('3:4');
  const [quality, setQuality] = useState<'1K' | '2K'>('2K');
  const [phase, setPhase] = useState<Phase>('idle');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [image, setImage] = useState<GeneratedImage | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [pricing, setPricing] = useState<ModelPricing | null>(null);
  const abort = useRef<AbortController | null>(null);

  // the prompt box starts in the interface language
  useEffect(() => { setDescription(t('wb.promptDefault')); }, [lang]);

  // the model's price is read once the account and its space are known, from LobeHub itself (a workspace may price differently)
  useEffect(() => {
    if (!active || !user || !ready) return;
    fetchImagePricing().then(setPricing, () => setPricing(null));
  }, [active, user, ready]);

  const run = useCallback(async () => {
    abort.current?.abort();
    const ctl = (abort.current = new AbortController());
    setPhase('generating');
    setError('');
    setStatus('');
    try {
      const img = await generateImage({ aspectRatio: ratio, prompt: buildPrototypePrompt(description), resolution: quality }, { onStatus: setStatus, signal: ctl.signal });
      setImage(img);
      setRefreshKey((k) => k + 1);
      setPhase('idle');
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      if (e instanceof NotSignedInError) account.expire();
      setError((e as Error).message);
      setPhase('error');
    }
  }, [account, description, quality, ratio]);

  /** Fetch a generated picture and hand it to the splitter. */
  const rig = useCallback(async (target: { url: string } | null = image) => {
    if (!target) return;
    setPhase('loading');
    try {
      const blob = await fetchGeneratedBlob(target.url);
      await studio.loadImageFile(new File([blob], 'generated.png', { type: blob.type || 'image/png' }));
      setPhase('idle');
    } catch (e) {
      setError((e as Error).message);
      setPhase('error');
    }
  }, [image, studio]);

  const leave = useCallback(async () => {
    await account.signOutNow();
    setImage(null);
  }, [account]);

  const creditsPerImage = imageCredits(pricing, { resolution: quality });

  return { busy: phase === 'generating' || phase === 'loading', description, error, image, leave, phase, quality, ratio, refreshKey, creditsPerImage, pricing, expire: account.expire, readOnly, ready, rig, run, session, space: account.space, setDescription, setQuality, setRatio, status, user };
}

export type Workbench = ReturnType<typeof useWorkbench>;
