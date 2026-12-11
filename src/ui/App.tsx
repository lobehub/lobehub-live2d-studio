import { ConfigProvider, ToastHost, toast } from '@lobehub/ui';
import { LazyMotion, domAnimation } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useMemo, useRef, useState } from 'react';

import { AccountProvider } from './account.tsx';
import { LeftPanel } from './components/LeftPanel.tsx';
import { RightPanel } from './components/RightPanel.tsx';
import { SpaceNotice } from './components/SpaceNotice.tsx';
import { SplitInspector } from './components/SplitInspector.tsx';
import { TopBar } from './components/TopBar.tsx';
import { UnsavedPrompt } from './components/UnsavedPrompt.tsx';
import { t } from './i18n.ts';
import { Studio } from './runtime.ts';
import { StudioProvider, useSnapshot } from './store.tsx';
import { styles } from './styles.ts';

function Shell({ studio }: { studio: Studio }) {
  const s = useSnapshot();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dragging, setDragging] = useState(false);

  // renderer + loop + the first model
  useEffect(() => {
    const canvas = canvasRef.current!;
    const detach = studio.attach(canvas);
    const wheel = (e: WheelEvent) => { e.preventDefault(); studio.onWheel(e); };
    canvas.addEventListener('wheel', wheel, { passive: false });
    void studio.loadSample();
    return () => {
      canvas.removeEventListener('wheel', wheel);
      detach();
    };
  }, [studio]);

  // theme follows the studio state (Lobe UI reads `data-theme` on any ancestor)
  useEffect(() => {
    document.documentElement.dataset.theme = s.theme;
    document.documentElement.style.colorScheme = s.theme;
  }, [s.theme]);

  useEffect(() => {
    if (s.message) toast.info(s.message.text);
  }, [s.message]);

  // closing or reloading with a model that was never exported loses it: let the browser ask first
  useEffect(() => {
    if (!s.unsaved) return;
    const leave = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [s.unsaved]);

  // drag & drop
  useEffect(() => {
    let depth = 0;
    const over = (e: DragEvent) => e.preventDefault();
    const enter = (e: DragEvent) => { e.preventDefault(); depth++; setDragging(true); };
    const leave = () => { depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      depth = 0;
      setDragging(false);
      void studio.loadFiles([...(e.dataTransfer?.files ?? [])]);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [studio]);

  return (
    <div className={styles.root} data-lang={s.lang} data-stage={s.stageBg} data-theme={s.theme}>
      <canvas
        className={styles.stage}
        id="stage"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => studio.onPointerDown(e.nativeEvent)}
        onPointerLeave={studio.onPointerLeave}
        onPointerMove={(e) => studio.onPointerMove(e.nativeEvent)}
        onPointerUp={(e) => studio.onPointerUp(e.nativeEvent)}
        ref={canvasRef}
        style={s.blank ? { visibility: 'hidden' } : undefined}
      />
      {s.blank && <div data-testid="blank-stage" style={{ alignItems: 'center', color: 'var(--lobe-color-text-tertiary, #888)', display: 'flex', fontSize: 16, inset: 0, justifyContent: 'center', pointerEvents: 'none', position: 'absolute' }}>{t('sw.blank')}</div>}
      <LeftPanel />
      <TopBar />
      <RightPanel />
      <SplitInspector />
      <UnsavedPrompt />
      <SpaceNotice />
      <ToastHost position={'bottom'} />
      {dragging && <div className={styles.drop}>{t('dropHint')}</div>}
    </div>
  );
}

export function App() {
  const studio = useMemo(() => new Studio(), []);
  return (
    <LazyMotion features={domAnimation} strict={false}>
      <ConfigProvider motion={m}>
        <StudioProvider studio={studio}>
          <AccountProvider>
            <Shell studio={studio} />
          </AccountProvider>
        </StudioProvider>
      </ConfigProvider>
    </LazyMotion>
  );
}
