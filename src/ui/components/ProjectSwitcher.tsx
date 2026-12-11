import { Button, DropdownMenu, Flexbox, Modal, Select, Text } from '@lobehub/ui';
import { ChevronLeft, MoreHorizontal, Pencil, Plus, Sparkles, Trash2, Upload, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { fetchSamples, type SampleEntry } from '../../lib/samples.ts';
import { type DraftRow, listDrafts, listProjects, type ProjectRow, renameProject } from '../../lib/projects.ts';
import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { NameModal } from './NameModal.tsx';
import { PanelBlock } from './PanelBlock.tsx';
import { GeneratePane } from './workbench/GeneratePane.tsx';
import type { Workbench } from './workbench/useWorkbench.ts';

const optionStyle = { alignItems: 'flex-start', border: '1px solid var(--lobe-color-border, rgba(128,128,128,.3))', borderRadius: 10, cursor: 'pointer', padding: 12 } as const;

/** The dialog behind “New work”: the three ways to start one. */
function NewWorkModal({ onAiSplit, onClose, open, samples, view, setView, wb }: { onAiSplit: (url: string) => void; onClose: () => void; open: boolean; samples: SampleEntry[]; setView: (v: 'choose' | 'generate') => void; view: 'choose' | 'generate'; wb: Workbench }) {
  const studio = useStudio();
  const [picking, setPicking] = useState(false);
  if (view === 'generate') {
    return (
      <Modal footer={null} onCancel={onClose} open={open} title={<Flexbox align={'center'} gap={4} horizontal><Button aria-label={t('art.cancel')} icon={ChevronLeft} onClick={() => setView('choose')} size={'small'} variant={'text'} />{t('sw.byGenerate')}</Flexbox>} width={640}>
        <div data-testid="new-work-generate" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          <GeneratePane onAiSplit={(url) => { onClose(); onAiSplit(url); }} wb={wb} />
        </div>
      </Modal>
    );
  }
  return (
    <Modal footer={null} onCancel={onClose} open={open} title={t('sw.new')} width={560}>
      <Flexbox data-testid="new-work" gap={10}>
        <Flexbox gap={8} horizontal>
          <Flexbox data-testid="new-generate" flex={1} gap={4} onClick={() => setView('generate')} role="button" style={optionStyle} tabIndex={0}>
            <Wand2 size={18} />
            <Text weight={600}>{t('sw.byGenerate')}</Text>
            <Text fontSize={12} type={'secondary'}>{t('sw.byGenerateHint')}</Text>
          </Flexbox>
          <Flexbox data-testid="new-upload" flex={1} gap={4} onClick={() => { onClose(); void studio.startCreating('split').then(() => window.dispatchEvent(new CustomEvent('studio:upload'))); }} role="button" style={optionStyle} tabIndex={0}>
            <Upload size={18} />
            <Text weight={600}>{t('sw.byUpload')}</Text>
            <Text fontSize={12} type={'secondary'}>{t('sw.byUploadHint')}</Text>
          </Flexbox>
          <Flexbox data-testid="new-sample" flex={1} gap={4} onClick={() => setPicking(!picking)} role="button" style={optionStyle} tabIndex={0}>
            <Sparkles size={18} />
            <Text weight={600}>{t('sw.bySample')}</Text>
            <Text fontSize={12} type={'secondary'}>{t('sw.bySampleHint')}</Text>
          </Flexbox>
        </Flexbox>
        {picking && samples.length > 0 && (
          <Flexbox gap={6} horizontal wrap={'wrap'}>
            {samples.map((x) => (
              <Button data-testid={`sample-${x.id}`} key={x.id} onClick={() => { onClose(); setPicking(false); void studio.loadSample(x.id); }} size={'small'}>{x.name}</Button>
            ))}
          </Flexbox>
        )}
      </Flexbox>
    </Modal>
  );
}

/**
 * The work being edited, at the top of the left panel: a select switches between the works on the account, and “New” opens the
 * dialog for starting one. Every panel after it edits this work: its autosaved draft is what is on the stage, and its saved
 * versions are in the Settings tab.
 */
export function ProjectSwitcher({ onAiSplit, wb }: { onAiSplit: (url: string) => void; wb: Workbench }) {
  const studio = useStudio();
  const { blank, draftId, model, projectId, projectName, projectsRev, unsaved } = useSnapshot();
  const [items, setItems] = useState<ProjectRow[]>([]);
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [samples, setSamples] = useState<SampleEntry[]>([]);
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<'choose' | 'generate'>('choose');
  // other panels (the ideas list) can open the dialog straight on the generate step
  useEffect(() => {
    const on = (e: Event) => { setView((e as CustomEvent<'choose' | 'generate'>).detail ?? 'choose'); setCreating(true); };
    window.addEventListener('studio:newwork', on);
    return () => window.removeEventListener('studio:newwork', on);
  }, []);
  const [renaming, setRenaming] = useState<ProjectRow | null>(null);
  const [confirming, setConfirming] = useState(false);
  const usable = !!wb.user && wb.ready;

  useEffect(() => { void fetchSamples().then(setSamples, () => setSamples([])); }, []);
  const load = useCallback(() => {
    listProjects().then(setItems, () => setItems([]));
    listDrafts().then(setDrafts, () => setDrafts([]));
  }, []);
  useEffect(() => { if (usable) load(); }, [usable, load, projectsRev]);

  const ids = new Set(items.map((p) => p.id));
  const pending = new Set(drafts.filter((d) => ids.has(d.id)).map((d) => d.id));
  const loose = drafts.filter((d) => !ids.has(d.id));
  const currentId = blank ? undefined : (projectId ?? draftId ?? undefined);
  // a sample on the stage is only a preview until it is edited: it is neither a work nor a draft
  const isSample = !blank && !projectId && !draftId && !unsaved && samples.some((x) => x.id === model?.name);
  const options = [
    ...items.map((p) => ({ at: pending.has(p.id) ? (drafts.find((d) => d.id === p.id)?.updatedAt ?? p.updatedAt) : p.updatedAt, id: p.id, label: `${p.name}${pending.has(p.id) ? ` · ${t('home.changed')}` : ''}` })),
    ...loose.map((d) => ({ at: d.updatedAt, id: d.id, label: `${d.name} · ${t('home.draftOnly')}` })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1)).map((o) => ({ label: o.label, value: o.id }));
  const placeholder = blank ? t('sw.untitled') : isSample ? `${t('sw.sample')} · ${model?.name}` : projectName || model?.name || t('sw.untitled');

  const choose = (id: string) => {
    if (id === currentId) return;
    const p = items.find((x) => x.id === id);
    void (p ? (pending.has(id) ? studio.openDraft(id, true) : studio.openProject(id)) : studio.openDraft(id));
  };
  const cur = items.find((p) => p.id === currentId) ?? null;

  if (!usable) return null;
  return (
    <>
      <PanelBlock gap={6} padding={8}>
        <Text fontSize={11} type={'secondary'}>{t('sw.title')}</Text>
        <Flexbox align={'center'} gap={6} horizontal>
          <Select data-testid="work-select" onChange={choose} options={options} placeholder={placeholder} style={{ flex: 1, minWidth: 0 }} value={currentId && options.some((o) => o.value === currentId) ? currentId : undefined} />
          {(cur || (currentId && loose.some((d) => d.id === currentId))) && (
            <DropdownMenu
              items={[
                ...(cur ? [{ icon: Pencil, key: 'rename', label: t('proj.rename'), onClick: () => setRenaming(cur) }] : []),
                { danger: true, icon: Trash2, key: 'delete', label: t('wb.delete'), onClick: () => setConfirming(true) },
              ]}
              placement={'bottomRight'}
            >
              <Button aria-label={t('art.more')} icon={MoreHorizontal} size={'small'} variant={'text'} />
            </DropdownMenu>
          )}
        </Flexbox>
        <Button block data-testid="new-project" icon={Plus} onClick={() => { setView('choose'); setCreating(true); }} size={'small'}>{t('sw.new')}</Button>
        {confirming && currentId && (
          <Flexbox align={'center'} data-testid="confirm-delete-project" gap={6} horizontal justify={'flex-end'}>
            <Text fontSize={12}>{t('proj.deleteAsk')}</Text>
            <Button onClick={() => setConfirming(false)} size={'small'}>{t('art.cancel')}</Button>
            <Button danger onClick={async () => { await (cur ? studio.removeProject(currentId) : studio.removeDraft(currentId)).catch((e: Error) => studio.say(e.message)); setConfirming(false); }} size={'small'} variant={'primary'}>{t('wb.confirmDelete')}</Button>
          </Flexbox>
        )}
      </PanelBlock>
      <NewWorkModal onAiSplit={onAiSplit} onClose={() => setCreating(false)} open={creating} samples={samples} setView={setView} view={view} wb={wb} />
      <NameModal
        initial={renaming?.name ?? ''}
        onClose={() => setRenaming(null)}
        onOk={async (n) => { const p = renaming; setRenaming(null); if (p) { await renameProject(p.id, n).catch((e: Error) => studio.say(e.message)); studio.touchProjects(); } }}
        open={renaming !== null}
        title={t('proj.rename')}
      />
    </>
  );
}
