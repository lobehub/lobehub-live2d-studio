import { useCallback, useEffect, useRef, useState } from 'react';

import {
  buildPrototypePrompt,
  fetchGeneratedBlob,
  fetchImagePricing,
  fetchSession,
  generateImage,
  type GeneratedImage,
  NotSignedInError,
  type SessionInfo,
  signOut,
} from '../../../lib/lobehub.ts';
import { imageCredits, type ModelPricing } from '../../../lib/imageCost.ts';
import { t } from '../../i18n.ts';
import { useSnapshot, useStudio } from '../../store.tsx';

export type Phase = 'idle' | 'generating' | 'loading' | 'error';
export type SessionState = SessionInfo | null | 'loading' | 'down';

/** Everything the generate / creations / ideas tabs share: the LobeHub session, the prompt, and the running generation. */
export function useWorkbench(active: boolean) {
  const studio = useStudio();
  const { lang } = useSnapshot();
  const [session, setSession] = useState<SessionState>('loading');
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
  const asked = useRef(false);

  // the prompt box starts in the interface language
  useEffect(() => { setDescription(t('wb.promptDefault')); }, [lang]);

  // the session is read once, the first time one of these tabs is opened
  useEffect(() => {
    if (!active || asked.current) return;
    asked.current = true;
    fetchSession().then(setSession, () => setSession('down'));
  }, [active]);

  const user = session && session !== 'loading' && session !== 'down' ? session.user : null;

  // the model's price is read once the account is known, from LobeHub itself
  useEffect(() => {
    if (!user) return;
    fetchImagePricing().then(setPricing, () => setPricing(null));
  }, [user]);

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
      if (e instanceof NotSignedInError) setSession({ lobehubUrl: '', user: null });
      setError((e as Error).message);
      setPhase('error');
    }
  }, [description, quality, ratio]);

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
    await signOut();
    setSession({ lobehubUrl: '', user: null });
    setImage(null);
  }, []);

  const creditsPerImage = imageCredits(pricing, { resolution: quality });

  return { busy: phase === 'generating' || phase === 'loading', description, error, image, leave, phase, quality, ratio, refreshKey, creditsPerImage, pricing, rig, run, session, setDescription, setQuality, setRatio, status, user };
}

export type Workbench = ReturnType<typeof useWorkbench>;
