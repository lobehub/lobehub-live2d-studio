import { Button, DropdownMenu, Flexbox, Modal, Select, Tag, Text } from '@lobehub/ui';
import { ChevronDown, MoreHorizontal, Pencil, Plus, Trash2, Upload, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { fetchSamples, type SampleEntry } from '../../lib/samples.ts';
import { type DraftRow, listDrafts, listProjects, type ProjectRow, renameProject } from '../../lib/projects.ts';
import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { NameModal } from './NameModal.tsx';
import { PanelBlock } from './PanelBlock.tsx';
import { GeneratePane } from './workbench/GeneratePane.tsx';
import type { Workbench } from './workbench/useWorkbench.ts';

const BUILTIN = 'builtin:';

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
  const [dialog, setDialog] = useState<'generate' | null>(null);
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
  // one flat list: the works first, then the built-in ones; a state is a small tag on the right of the name
  const row = (name: string, tag?: string) => (
    <Flexbox align={'center'} gap={8} horizontal justify={'space-between'}>
      <Text ellipsis style={{ flex: 1, minWidth: 0 }}>{name}</Text>
      {tag && <Tag size={'small'}>{tag}</Tag>}
    </Flexbox>
  );
  const { lang } = useSnapshot();
  const mine = [
    ...items.map((p) => ({ at: pending.has(p.id) ? (drafts.find((d) => d.id === p.id)?.updatedAt ?? p.updatedAt) : p.updatedAt, label: row(p.name), value: p.id })),
    ...loose.map((d) => ({ at: d.updatedAt, label: row(d.name), value: d.id })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1));
  const builtin = samples.map((x) => ({ label: row(lang === 'zh' && x.nameZh ? x.nameZh : x.name, t('sw.sample')), value: `${BUILTIN}${x.id}` }));
  const groups = [...mine, ...builtin];
  const options = mine;
  const placeholder = isSample ? `${t('sw.sample')} · ${model?.name}` : projectName || model?.name || t('sw.untitled');

  const choose = (id: string) => {
    if (id.startsWith(BUILTIN)) { void studio.loadSample(id.slice(BUILTIN.length)); return; }
    if (id === currentId) return;
    const p = items.find((x) => x.id === id);
    void (p ? (pending.has(id) ? studio.openDraft(id, true) : studio.openProject(id)) : studio.openDraft(id));
  };
  const cur = items.find((p) => p.id === currentId) ?? null;

  if (!usable) return null;
  return (
    <>
      <PanelBlock gap={6} padding={8}>
        {/* the selected item is told by its highlight; the check mark would push the tags off the right edge */}
        <style>{'.l2d-work-dropdown .lobe-select__item-indicator{display:none}'}</style>
        <Text fontSize={11} type={'secondary'}>{t('sw.title')}</Text>
        <Flexbox align={'center'} gap={6} horizontal>
          <Select data-testid="work-select" listHeight={288} popupClassName="l2d-work-dropdown" onChange={choose} options={groups} placeholder={placeholder} style={{ flex: 1, minWidth: 0 }} value={currentId && options.some((o) => o.value === currentId) ? currentId : isSample ? `${BUILTIN}${model?.name}` : undefined} />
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
