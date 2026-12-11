import { ActionIcon, Button, Flexbox, Select, Tabs, Tag, Text } from '@lobehub/ui';
import { LobeHub } from '@lobehub/icons';
import { PanelBlock } from './PanelBlock';
import { Images, Layers, Lightbulb, Moon, ScanFace, SlidersHorizontal, Sun, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { ToggleButton } from './ToggleButton.tsx';
import { fetchGeneratedBlob } from '../../lib/lobehub.ts';
import { rawToCanvas } from '../imageio.ts';
import { fetchGalleryBlob } from '../../lib/gallery.ts';
import { fetchSamples, type SampleEntry } from '../../lib/samples.ts';
import { CreationsPane } from './workbench/CreationsPane.tsx';
import { ProjectSwitcher } from './ProjectSwitcher.tsx';
import { AccountMenu } from './AccountMenu.tsx';
import { SplitPane } from './workbench/SplitPane.tsx';
import { useAccount } from '../account.tsx';
import { type SplitSession as SplitSessionType, SplitSession } from '../splitSession.ts';
import { GeneratePane } from './workbench/GeneratePane.tsx';
import { IdeasPane } from './workbench/IdeasPane.tsx';
import { useWorkbench } from './workbench/useWorkbench.ts';

import { EXPRESSIONS, MOTION_DURATION, type ExpressionId, type MotionId } from '../../core/controller.ts';
import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { styles } from '../styles.ts';

const REPO_URL = 'https://github.com/lobehub/lobehub-live2d-studio';


function Section({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <PanelBlock gap={8} padding={12}>
      <Text fontSize={12} type={'secondary'} weight={600}>
        {title}
      </Text>
      {children}
    </PanelBlock>
  );
}


export function LeftPanel() {
  const studio = useStudio();
  const [samples, setSamples] = useState<SampleEntry[]>([]);
  useEffect(() => {
    void fetchSamples().then(setSamples);
  }, []);
  const s = useSnapshot();
  const fileRef = useRef<HTMLInputElement>(null);
  const layerRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState('control');
  // the home page's “start creating” picks where the editor begins
  useEffect(() => {
    const on = (e: Event) => setTab((e as CustomEvent<string>).detail);
    window.addEventListener('studio:tab', on);
    return () => window.removeEventListener('studio:tab', on);
  }, []);
  const account = useAccount();
  // autosave needs an account that may write in this space
  useEffect(() => { studio.setDraftsEnabled(!!account.user && account.ready && !account.readOnly); }, [studio, account.user, account.ready, account.readOnly]);
  const aiRef = useRef<HTMLInputElement>(null);
  // the split in progress: kept while the page is open, so it can be looked at and changed
  const [session, setSession] = useState<SplitSessionType | null>(null);
  const wb = useWorkbench(tab !== 'control' || session !== null);
  useEffect(() => () => session?.dispose(), [session]);
  // a project, draft, sample or file opened on the stage replaces what the split was showing: drop the old session instead of listing its layers
  const loadRev = useRef(s.loadRev);
  useEffect(() => {
    if (s.loadRev === loadRev.current) return;
    loadRev.current = s.loadRev;
    setSession(null);
    // continuing a saved work goes to the split page, where its parts are
    setTab((cur) => (cur === 'control' ? cur : 'split'));
    // a work saved with its split goes back to the layer list; its fine-tuned model on the stage is left as it is
    const pending = studio.pendingSplit;
    studio.pendingSplit = null;
    if (pending) {
      const next = new SplitSession(pending.source, 'restored', { onAssemble: (split, first) => studio.applySplit(split, first), onAuthError: wb.expire });
      setSession(next);
      void next.init({ assemble: false }).then(() => next.restore(pending.layers, { assemble: false }));
    }
  }, [s.loadRev]);
  // what the split panel holds is stored with the work, so it can come back to it
  useEffect(() => {
    studio.splitProvider = () => session?.exportState() ?? null;
    return () => { studio.splitProvider = null; };
  }, [session, studio]);
  const openAi = (src: Blob | string, name = 'generated') =>
    studio.confirmReplace(async () => {
      let blob: Blob;
      try {
        blob = typeof src === 'string' ? await fetchGeneratedBlob(src) : src;
      } catch (e) {
        studio.say(`${t('failed')}: ${(e as Error).message}`);
        return;
      }
      const next = new SplitSession(blob, src instanceof File ? src.name.replace(/\.[^.]+$/, '') : name, {
        onAssemble: (split, first) => studio.applySplit(split, first),
        onAuthError: wb.expire,
      });
      setSession(next);
      setTab('split');
      void next.init();
    });

  return (
    <Flexbox className={styles.left} gap={8}>
      <Flexbox gap={8} style={{ flex: 1, minHeight: 0, overflowY: 'auto', scrollbarWidth: 'none' }}>
      <PanelBlock align={'center'} gap={8} horizontal padding={12}>
        <LobeHub.Color size={22} />
        <Text fontSize={15} style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap' }} weight={600}>
          {t('title')}
        </Text>
        <ActionIcon aria-label={`${t('theme')}: ${t(`theme.${s.themeMode}`)}`} data-toggle="bg" icon={s.themeMode === 'dark' ? Moon : Sun} onClick={() => studio.setThemeMode(s.themeMode === 'dark' ? 'light' : 'dark')} size={'small'} title={`${t('theme')}: ${t(`theme.${s.themeMode}`)}`} />
        <a aria-label="GitHub" href={REPO_URL} rel="noreferrer" style={{ color: 'inherit', display: 'inline-flex', opacity: 0.7 }} target="_blank" title="GitHub">
          <svg fill="currentColor" height="18" viewBox="0 0 24 24" width="18">
            <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.02 1.76 2.68 1.25 3.34.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
          </svg>
        </a>
      </PanelBlock>

      <ProjectSwitcher wb={wb} />

      <PanelBlock className={styles.sticky} padding={4}>
        <Tabs
          activeKey={tab}
          items={(
            [
              ['control', SlidersHorizontal, t('tab.control')],
              ['generate', Wand2, t('wb.tabGenerate')],
              ['works', Images, t('tab.works')],
              ['split', Layers, t('tab.split')],
              ['ideas', Lightbulb, t('tab.ideas')],
            ] as const
          ).map(([key, Icon, label]) => ({
            // only the open tab spells its name, so five tabs fit a narrow panel; the others say theirs on hover
            icon: <span title={label} style={{ display: 'inline-flex' }}><Icon size={14} /></span>,
            key,
            label: key === tab ? label : '',
          }))}
          onChange={setTab}
          size={'small'}
          variant={'rounded'}
        />
      </PanelBlock>

      {tab === 'control' && (
        <>
      <Section title={t('sample2')}>
        <Select
          data-testid="sample-select"
          disabled={s.loading || samples.length === 0}
          id="select-sample"
          onChange={(id: string) => void studio.loadSample(id)}
          options={samples.map((x) => ({ label: x.name, value: x.id }))}
          placeholder={t('sample2')}
          style={{ width: '100%' }}
          value={samples.some((x) => x.id === s.model?.name) ? s.model?.name : undefined}
        />
      </Section>

      <Section title={t('expressions')}>
        <Flexbox gap={6} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
          {(Object.keys(EXPRESSIONS) as ExpressionId[]).map((id) => (
            <ToggleButton data-expr={id} key={id} onClick={() => studio.setExpression(id)} pressed={s.expression === id} size={'small'}>
              {t(`expr.${id}`)}
            </ToggleButton>
          ))}
        </Flexbox>
      </Section>

      <Section title={t('motions')}>
        <Flexbox gap={6} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
          {(Object.keys(MOTION_DURATION) as MotionId[]).map((id) => (
            <ToggleButton data-motion={id} key={id} onClick={() => studio.triggerMotion(id)} pressed={s.playing.includes(id)} size={'small'}>
              {t(`motion.${id}`)}
            </ToggleButton>
          ))}
        </Flexbox>
      </Section>

      <PanelBlock padding={'8px 12px'}>
        <Text fontSize={12} style={{ lineHeight: 1.67 }} type={'secondary'}>
          {t('hint')}
        </Text>
      </PanelBlock>

      <>
        <input
          accept="image/png,image/jpeg,image/webp"
          hidden
          id="file-input"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void studio.loadImageFile(f);
            e.target.value = '';
          }}
          ref={fileRef}
          type="file"
        />
        <input
          accept=".zip,image/png,application/json"
          hidden
          id="layered-input"
          multiple
          onChange={(e) => {
            const f = [...(e.target.files ?? [])];
            if (f.length) void studio.loadLayered(f);
            e.target.value = '';
          }}
          ref={layerRef}
          type="file"
        />
      </>

        </>
      )}
      {tab === 'generate' && <GeneratePane onAiSplit={(url) => void openAi(url)} wb={wb} />}
      {tab === 'split' && <SplitPane onClose={() => setSession(null)} onPick={() => aiRef.current?.click()} onPickLocal={() => fileRef.current?.click()} onPickArtwork={(item) => void fetchGalleryBlob(item.id).then((b) => openAi(b, item.name), (e: Error) => studio.say(`${t('failed')}: ${e.message}`))} session={session} wb={wb} />}
      {tab === 'split' && (
        <Flexbox gap={8}>
          <Button block data-testid="import-layered" icon={Images} onClick={() => document.getElementById('layered-input')?.click()} size={'small'}>{t('importLayered')}</Button>
          <Button block data-testid="resplit-current" disabled={!s.model} onClick={() => { const m = s.model; if (m) rawToCanvas(m.source).toBlob((b) => { if (b) void openAi(b, m.name); }, 'image/png'); }} size={'small'}>{t('resplitCurrent')}</Button>
          <Button block data-testid="open-inspector" disabled={!s.model} icon={ScanFace} onClick={studio.openInspector} size={'small'}>{t('inspector')}</Button>
        </Flexbox>
      )}
      {tab === 'works' && <CreationsPane onAiSplit={(blob, name) => void openAi(blob, name)} wb={wb} />}
      {tab === 'ideas' && <IdeasPane onPick={(prompt) => { wb.setDescription(prompt); setTab('generate'); }} />}

      {s.model && (
        <Text className={styles.mono} fontSize={12} id="meta" style={{ paddingInline: 4 }} type={'secondary'}>
          {s.model.name} · {s.model.canvas.width}×{s.model.canvas.height} · {s.triangles} {t('tris')} · {s.fps ? s.fps : '--'} FPS
        </Text>
      )}
      {s.unsaved && (
        <Flexbox align={'center'} data-testid="unsaved-note" gap={6} horizontal style={{ paddingInline: 4 }}>
          <Tag color={'warning'}>{t('unsaved.tag')}</Tag>
          <Text data-testid="draft-status" fontSize={12} type={s.draftAt ? 'success' : 'secondary'}>{s.draftAt ? t('draft.saved') : account.user ? t('draft.pending') : t('unsaved.note')}</Text>
        </Flexbox>
      )}
      </Flexbox>
      <input
        accept="image/png,image/jpeg,image/webp"
        hidden
        id="ai-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void openAi(f);
          e.target.value = '';
        }}
        ref={aiRef}
        type="file"
      />
      <PanelBlock padding={0}>
        <AccountMenu />
      </PanelBlock>
    </Flexbox>
  );
}
