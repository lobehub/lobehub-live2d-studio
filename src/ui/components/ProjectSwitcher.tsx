import { Button, DropdownMenu, Flexbox, Modal, Select, Tag, Text } from '@lobehub/ui';
import { MoreHorizontal, Pencil, Plus, Sparkles, Trash2, Upload, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { fetchSamples, type SampleEntry } from '../../lib/samples.ts';
import { type DraftRow, listDrafts, listProjects, type ProjectRow, renameProject } from '../../lib/projects.ts';
import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { NameModal } from './NameModal.tsx';
import { PanelBlock } from './PanelBlock.tsx';
import { GeneratePane } from './workbench/GeneratePane.tsx';
import type { Workbench } from './workbench/useWorkbench.ts';

/** One way to start a work: a tile with its icon, an optional badge, a title and a line saying what it does. */
function OptionCard({ active, badge, desc, icon: Icon, onClick, testId, title }: { active?: boolean; badge?: { color: 'processing' | 'success'; text: string }; desc: string; icon: typeof Wand2; onClick: () => void; testId: string; title: string }) {
  const [hover, setHover] = useState(false);
  const lit = active || hover;
  return (
    <div
      data-active={active || undefined}
      data-testid={testId}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      role="button"
      style={{
        background: active ? 'rgba(22,119,255,.14)' : 'var(--lobe-color-fill-quaternary, rgba(128,128,128,.06))',
        border: `1px solid ${lit ? '#3b9eff' : 'var(--lobe-color-border-secondary, rgba(128,128,128,.25))'}`,
        borderRadius: 14,
        cursor: 'pointer',
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
        gap: 14,
        minWidth: 0,
        padding: 14,
        transition: 'border-color .15s, background .15s',
      }}
      tabIndex={0}
    >
      <Flexbox align={'center'} horizontal justify={'space-between'}>
        <div style={{ alignItems: 'center', background: 'var(--lobe-color-fill-secondary, rgba(128,128,128,.18))', borderRadius: 10, display: 'flex', height: 36, justifyContent: 'center', width: 36 }}>
          <Icon size={18} />
        </div>
        {badge && <Tag color={badge.color} size={'small'}>{badge.text}</Tag>}
      </Flexbox>
      <Flexbox gap={4}>
        <Text fontSize={15} weight={700}>{title}</Text>
        <Text fontSize={12} type={'secondary'}>{desc}</Text>
      </Flexbox>
    </div>
  );
}

type NewView = 'generate' | 'sample' | 'upload';

/** The dialog behind “New work”: one level. The three ways to start sit on top as tabs, and what the chosen one needs is right below. */
function NewWorkModal({ onAiSplit, onClose, open, samples, setView, view, wb }: { onAiSplit: (url: string) => void; onClose: () => void; open: boolean; samples: SampleEntry[]; setView: (v: NewView) => void; view: NewView; wb: Workbench }) {
  const studio = useStudio();
  const { lang } = useSnapshot();
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <Modal footer={null} onCancel={onClose} open={open} title={t('sw.new')} width={880}>
      <Flexbox data-testid="new-work" gap={14}>
        <Flexbox gap={10} horizontal>
          <OptionCard active={view === 'generate'} badge={{ color: 'processing', text: t('sw.tagRec') }} desc={t('sw.byGenerateHint')} icon={Wand2} onClick={() => setView('generate')} testId="new-generate" title={t('sw.byGenerate')} />
          <OptionCard active={view === 'upload'} desc={t('sw.byUploadHint')} icon={Upload} onClick={() => setView('upload')} testId="new-upload" title={t('sw.byUpload')} />
          <OptionCard active={view === 'sample'} badge={{ color: 'success', text: t('sw.tagFree') }} desc={t('sw.bySampleHint')} icon={Sparkles} onClick={() => setView('sample')} testId="new-sample" title={t('sw.bySample')} />
        </Flexbox>

        {view === 'generate' && (
          <div data-testid="new-work-generate" style={{ maxHeight: '55vh', overflowY: 'auto' }}>
            <GeneratePane onAiSplit={(url) => { onClose(); onAiSplit(url); }} wb={wb} />
          </div>
        )}

        {view === 'upload' && (
          <Flexbox
            align={'center'}
            data-testid="new-work-upload"
            gap={8}
            justify={'center'}
            onClick={() => { onClose(); void studio.startCreating('split').then(() => window.dispatchEvent(new CustomEvent('studio:upload'))); }}
            role="button"
            style={{ border: '1px dashed var(--lobe-color-border, rgba(128,128,128,.4))', borderRadius: 14, cursor: 'pointer', minHeight: 180, padding: 24 }}
            tabIndex={0}
          >
            <Upload size={28} />
            <Text weight={600}>{t('sw.uploadPick')}</Text>
            <Text fontSize={12} type={'secondary'}>{t('sw.uploadHint2')}</Text>
          </Flexbox>
        )}

        {view === 'sample' && (
          <Flexbox data-testid="new-work-samples" gap={14}>
            <style>{`@keyframes l2d-bob{0%,100%{transform:translateY(0) rotate(0)}30%{transform:translateY(-6px) rotate(-1.2deg)}70%{transform:translateY(-3px) rotate(1.2deg)}} .l2d-sample img{transition:transform .25s} .l2d-sample:hover img,.l2d-sample[data-active] img{animation:l2d-bob 2.4s ease-in-out infinite;transform-origin:50% 90%}`}</style>
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
              {samples.map((x) => {
                const on = chosen === x.id;
                return (
                  <div
                    className="l2d-sample"
                    data-active={on || undefined}
                    data-testid={`sample-${x.id}`}
                    key={x.id}
                    onClick={() => setChosen(x.id)}
                    onDoubleClick={() => { onClose(); void studio.loadSample(x.id); }}
                    role="button"
                    style={{ background: on ? 'rgba(22,119,255,.14)' : 'var(--lobe-color-fill-quaternary, rgba(128,128,128,.06))', border: `1px solid ${on ? '#3b9eff' : 'var(--lobe-color-border-secondary, rgba(128,128,128,.25))'}`, borderRadius: 14, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 10, padding: 10, transition: 'border-color .15s, background .15s, box-shadow .15s', boxShadow: on ? '0 6px 20px rgba(22,119,255,.25)' : undefined }}
                    tabIndex={0}
                  >
                    <div style={{ aspectRatio: '3 / 4', background: '#fff', borderRadius: 10, overflow: 'hidden' }}>
                      {x.thumb && <img alt="" loading="lazy" src={x.thumb} style={{ height: '100%', objectFit: 'cover', objectPosition: 'top', width: '100%' }} />}
                    </div>
                    <Text ellipsis fontSize={14} weight={600}>{lang === 'zh' && x.nameZh ? x.nameZh : x.name}</Text>
                  </div>
                );
              })}
            </div>
            <Button block data-testid="sample-confirm" disabled={!chosen} onClick={() => { const id = chosen; if (!id) return; onClose(); void studio.loadSample(id); }} type={'primary'}>{t('sw.createFromSample')}</Button>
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
  const [view, setView] = useState<NewView>('generate');
  // other panels (the ideas list) can open the dialog straight on the generate step
  useEffect(() => {
    const on = (e: Event) => { setView((e as CustomEvent<NewView>).detail ?? 'generate'); setCreating(true); };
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
        <Button block data-testid="new-project" icon={Plus} onClick={() => { setCreating(true); }} size={'small'}>{t('sw.new')}</Button>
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
