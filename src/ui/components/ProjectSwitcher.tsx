import { Button, DropdownMenu, Flexbox, Input, Modal, Select, Text } from '@lobehub/ui';
import { ChevronDown, MoreHorizontal, Pencil, Plus, Search, Sparkles, Trash2, Upload, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { fetchSamples, type SampleEntry } from '../../lib/samples.ts';
import { type DraftRow, listDrafts, listProjects, type ProjectRow, renameProject } from '../../lib/projects.ts';
import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { CharacterStage } from './CharacterStage.tsx';
import { NameModal } from './NameModal.tsx';
import { PanelBlock } from './PanelBlock.tsx';
import { GeneratePane } from './workbench/GeneratePane.tsx';
import type { Workbench } from './workbench/useWorkbench.ts';

/** “From a sample”: the characters as picture cards on the left, the chosen one moving on a stage on the right. */
function SampleModal({ onClose, open, samples }: { onClose: () => void; open: boolean; samples: SampleEntry[] }) {
  const studio = useStudio();
  const { lang } = useSnapshot();
  const [chosen, setChosen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  // the first character is shown moving as soon as the dialog opens
  useEffect(() => { if (open && !chosen && samples.length) setChosen(samples[0].id); }, [open, chosen, samples]);
  const picked = samples.find((x) => x.id === chosen) ?? null;
  const label = (x: SampleEntry) => (lang === 'zh' && x.nameZh ? x.nameZh : x.name);
  const q = query.trim().toLowerCase();
  const shown = q ? samples.filter((x) => `${x.name} ${x.nameZh ?? ''}`.toLowerCase().includes(q)) : samples;
  return (
    <Modal footer={null} onCancel={onClose} open={open} title={t('sw.bySample')} width={1240}>
      <Flexbox data-testid="new-work-samples" gap={16} horizontal style={{ alignItems: 'stretch' }}>
        <Flexbox gap={12} style={{ flex: 1, minWidth: 0 }}>
          <Input allowClear onChange={(e) => setQuery(e.target.value)} placeholder={t('sw.search')} prefix={<Search size={14} />} value={query} />
          <div data-testid="sample-grid" style={{ alignContent: 'start', display: 'grid', gap: 14, gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', height: 'calc(88vh - 190px)', overflowY: 'auto', padding: 3 }}>
            {shown.map((x) => {
              const on = chosen === x.id;
              return (
                <div
                  data-active={on || undefined}
                  data-testid={`sample-${x.id}`}
                  key={x.id}
                  onClick={() => setChosen(x.id)}
                  onDoubleClick={() => { onClose(); void studio.loadSample(x.id); }}
                  role="button"
                  style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}
                  tabIndex={0}
                >
                  <div style={{ aspectRatio: '1 / 1', background: '#fff', border: `2px solid ${on ? '#3b9eff' : 'transparent'}`, borderRadius: 14, boxShadow: on ? '0 6px 20px rgba(22,119,255,.28)' : undefined, overflow: 'hidden', position: 'relative', transition: 'border-color .15s, box-shadow .15s' }}>
                    {x.thumb && <img alt="" loading="lazy" src={x.thumb} style={{ height: '100%', objectFit: 'cover', objectPosition: 'top', width: '100%' }} />}
                    {on && <span style={{ background: '#3b9eff', borderRadius: 999, color: '#fff', fontSize: 12, left: 8, padding: '2px 10px', position: 'absolute', top: 8 }}>{t('sw.picked')}</span>}
                  </div>
                  <Text ellipsis fontSize={14} weight={600}>{label(x)}</Text>
                </div>
              );
            })}
            {!shown.length && <Text fontSize={12} type={'secondary'}>{t('sw.noMatch')}</Text>}
          </div>
        </Flexbox>
        <Flexbox gap={12} style={{ flex: '0 0 400px', minWidth: 0 }}>
          <div style={{ flex: 1, minHeight: 440 }}>
            <CharacterStage sample={picked} />
          </div>
          <Button block data-testid="sample-confirm" disabled={!picked} onClick={() => { if (!picked) return; onClose(); void studio.loadSample(picked.id); }} size={'large'} type={'primary'}>{t('sw.createFromSample')}</Button>
        </Flexbox>
      </Flexbox>
    </Modal>
  );
}

/** “AI generate”: the form and the picture side by side. */
function GenerateModal({ onAiSplit, onClose, open, wb }: { onAiSplit: (url: string) => void; onClose: () => void; open: boolean; wb: Workbench }) {
  return (
    <Modal footer={null} onCancel={onClose} open={open} title={t('sw.byGenerate')} width={960}>
      <div data-testid="new-work-generate" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
        <GeneratePane onAiSplit={(url) => { onClose(); onAiSplit(url); }} wb={wb} />
      </div>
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
  const { draftId, model, projectId, projectName, projectsRev, unsaved } = useSnapshot();
  const [items, setItems] = useState<ProjectRow[]>([]);
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [samples, setSamples] = useState<SampleEntry[]>([]);
  const [dialog, setDialog] = useState<'generate' | 'sample' | null>(null);
  // other panels (the ideas list) can open the generate dialog directly
  useEffect(() => {
    const on = () => setDialog('generate');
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
  const currentId = projectId ?? draftId ?? undefined;
  // a sample on the stage is only a preview until it is edited: it is neither a work nor a draft
  const isSample = !projectId && !draftId && !unsaved && samples.some((x) => x.id === model?.name);
  const options = [
    ...items.map((p) => ({ at: pending.has(p.id) ? (drafts.find((d) => d.id === p.id)?.updatedAt ?? p.updatedAt) : p.updatedAt, id: p.id, label: `${p.name}${pending.has(p.id) ? ` · ${t('home.changed')}` : ''}` })),
    ...loose.map((d) => ({ at: d.updatedAt, id: d.id, label: `${d.name} · ${t('home.draftOnly')}` })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1)).map((o) => ({ label: o.label, value: o.id }));
  const placeholder = isSample ? `${t('sw.sample')} · ${model?.name}` : projectName || model?.name || t('sw.untitled');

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
        <DropdownMenu
          items={[
            { icon: Wand2, key: 'generate', label: t('sw.byGenerate'), onClick: () => setDialog('generate') },
            // the system file picker opens straight away: it has to happen inside the click
            { icon: Upload, key: 'upload', label: t('sw.byUpload'), onClick: () => window.dispatchEvent(new CustomEvent('studio:upload')) },
            { icon: Sparkles, key: 'sample', label: t('sw.bySample'), onClick: () => setDialog('sample') },
          ]}
          placement={'bottomLeft'}
        >
          <Button block data-testid="new-project" icon={Plus} size={'small'}>{t('sw.new')} <ChevronDown size={12} /></Button>
        </DropdownMenu>
        {confirming && currentId && (
          <Flexbox align={'center'} data-testid="confirm-delete-project" gap={6} horizontal justify={'flex-end'}>
            <Text fontSize={12}>{t('proj.deleteAsk')}</Text>
            <Button onClick={() => setConfirming(false)} size={'small'}>{t('art.cancel')}</Button>
            <Button danger onClick={async () => { await (cur ? studio.removeProject(currentId) : studio.removeDraft(currentId)).catch((e: Error) => studio.say(e.message)); setConfirming(false); }} size={'small'} variant={'primary'}>{t('wb.confirmDelete')}</Button>
          </Flexbox>
        )}
      </PanelBlock>
      <GenerateModal onAiSplit={onAiSplit} onClose={() => setDialog(null)} open={dialog === 'generate'} wb={wb} />
      <SampleModal onClose={() => setDialog(null)} open={dialog === 'sample'} samples={samples} />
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
