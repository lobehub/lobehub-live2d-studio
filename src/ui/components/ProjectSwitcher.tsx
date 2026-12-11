import { Avatar, Button, DropdownMenu, Flexbox, Modal, Popover, Tag, Text } from '@lobehub/ui';
import { LobeHub } from '@lobehub/icons';
import { Check, ChevronDown, MoreHorizontal, Pencil, Plus, Trash2, Upload, Wand2 } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useState } from 'react';

import { fetchSamples, type SampleEntry } from '../../lib/samples.ts';
import { type DraftRow, listDrafts, listProjects, type ProjectRow, projectFileUrl, renameProject } from '../../lib/projects.ts';
import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { NameModal } from './NameModal.tsx';
import { PanelBlock } from './PanelBlock.tsx';
import { GeneratePane } from './workbench/GeneratePane.tsx';
import type { Workbench } from './workbench/useWorkbench.ts';

const BUILTIN = 'builtin:';
const ROW = { alignItems: 'center', background: 'transparent', border: 0, borderRadius: 6, color: 'inherit', cursor: 'pointer', display: 'flex', font: 'inherit', gap: 8, padding: '6px 8px', textAlign: 'left', width: '100%' } as const;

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
export function ProjectSwitcher({ actions, onAiSplit, wb }: { actions?: ReactNode; onAiSplit: (url: string) => void; wb: Workbench }) {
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
  const [open, setOpen] = useState(false);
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
  const { lang } = useSnapshot();
  const mine = [
    ...items.map((p) => ({ at: pending.has(p.id) ? (drafts.find((d) => d.id === p.id)?.updatedAt ?? p.updatedAt) : p.updatedAt, label: p.name, thumb: p.thumb ? projectFileUrl(p.id, 'thumb.png') : undefined, value: p.id })),
    ...loose.map((d) => ({ at: d.updatedAt, label: d.name, thumb: undefined as string | undefined, value: d.id })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1));
  const builtin = samples.map((x) => ({ label: lang === 'zh' && x.nameZh ? x.nameZh : x.name, tag: t('sw.sample'), thumb: x.thumb, value: `${BUILTIN}${x.id}` }));
  const currentValue = currentId && mine.some((o) => o.value === currentId) ? currentId : isSample ? `${BUILTIN}${model?.name}` : undefined;
  const sampleNow = isSample ? samples.find((x) => x.id === model?.name) : undefined;
  const title = sampleNow ? (lang === 'zh' && sampleNow.nameZh ? sampleNow.nameZh : sampleNow.name) : projectName || model?.name || t('sw.untitled');

  const choose = (id: string) => {
    setOpen(false);
    if (id.startsWith(BUILTIN)) { void studio.loadSample(id.slice(BUILTIN.length)); return; }
    if (id === currentId) return;
    const p = items.find((x) => x.id === id);
    void (p ? (pending.has(id) ? studio.openDraft(id, true) : studio.openProject(id)) : studio.openDraft(id));
  };
  const cur = items.find((p) => p.id === currentId) ?? null;

  const all = [...mine.map((o) => ({ ...o, tag: undefined as string | undefined })), ...builtin];
  const avatar = (name: string, thumb?: string) => thumb
    ? <Avatar avatar={thumb} shape={'square'} size={22} title={name} />
    : <span aria-hidden style={{ alignItems: 'center', background: 'var(--lobe-color-fill-secondary, rgba(128,128,128,.16))', borderRadius: 4, display: 'inline-flex', flex: 'none', fontSize: 12, fontWeight: 600, height: 22, justifyContent: 'center', width: 22 }}>{name.slice(0, 1).toUpperCase()}</span>;
  const item = (label: string, value: string, thumb?: string, tag?: string) => (
    <button aria-current={value === currentValue || undefined} data-testid="work-option" key={value} onClick={() => choose(value)} style={{ ...ROW, background: value === currentValue ? 'var(--lobe-color-fill-secondary, rgba(128,128,128,.16))' : 'transparent' }} type="button">
      {avatar(label, thumb)}
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      {tag && <Tag size={'small'}>{tag}</Tag>}
      {value === currentValue && <Check size={14} />}
    </button>
  );
  const canManage = !!cur || (!!currentId && loose.some((d) => d.id === currentId));
  // the list only switches: no groups, the built-in ones carry a small tag
  const content = (
    <Flexbox data-testid="work-menu" gap={2} style={{ maxHeight: 420, maxWidth: 320, minWidth: 180, overflowY: 'auto', width: 'max-content' }}>
      {all.length === 0 && <Text fontSize={12} style={{ padding: '2px 8px' }} type={'secondary'}>{t('sw.none')}</Text>}
      {all.map((o) => item(o.label, o.value, o.thumb, o.tag))}
    </Flexbox>
  );
  const currentThumb = sampleNow?.thumb ?? all.find((o) => o.value === currentValue)?.thumb;

  // signed out: the header is just the brand, there are no works to switch between
  if (!usable) {
    return (
      <PanelBlock align={'center'} gap={8} horizontal padding={12}>
        <LobeHub.Color size={22} />
        <Text fontSize={15} style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap' }} weight={600}>{t('title')}</Text>
        {actions}
      </PanelBlock>
    );
  }
  return (
    <>
      <PanelBlock gap={6} padding={8}>
        <Flexbox align={'center'} gap={8} horizontal>
          <Popover content={content} onOpenChange={setOpen} open={open} placement={'bottomLeft'} trigger={'click'}>
            <button aria-label={`${t('sw.title')}: ${title}`} data-testid="work-select" style={{ ...ROW, flex: '0 1 auto', maxWidth: '100%', minWidth: 0, padding: '4px 8px', width: 'auto' }} type="button">
              {avatar(title, currentThumb)}
              <Text ellipsis style={{ minWidth: 0 }} weight={600}>{title}</Text>
              <ChevronDown size={14} style={{ flex: 'none', opacity: 0.6 }} />
            </button>
          </Popover>
          <span style={{ flex: 1 }} />
          {actions}
        </Flexbox>
        <Flexbox align={'center'} gap={6} horizontal>
          <DropdownMenu
            items={[
              { icon: Wand2, key: 'generate', label: t('sw.byGenerate'), onClick: () => setDialog('generate') },
              // the system file picker opens straight away: it has to happen inside the click
              { icon: Upload, key: 'upload', label: t('sw.byUpload'), onClick: () => window.dispatchEvent(new CustomEvent('studio:upload')) },
            ]}
            placement={'bottomLeft'}
            // the menu is as wide as the button it opens from
            popupProps={{ style: { minWidth: 'var(--anchor-width)' } }}
          >
            <Button block data-testid="new-project" icon={Plus} size={'small'} style={{ flex: 1 }}>{t('sw.new')} <ChevronDown size={12} /></Button>
          </DropdownMenu>
          {canManage && (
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
      </PanelBlock>
      {confirming && currentId && (
        <PanelBlock gap={6} padding={8}>
          <Flexbox align={'center'} data-testid="confirm-delete-project" gap={6} horizontal justify={'flex-end'}>
            <Text fontSize={12}>{t('proj.deleteAsk')}</Text>
            <Button onClick={() => setConfirming(false)} size={'small'}>{t('art.cancel')}</Button>
            <Button danger onClick={async () => { await (cur ? studio.removeProject(currentId) : studio.removeDraft(currentId)).catch((e: Error) => studio.say(e.message)); setConfirming(false); }} size={'small'} variant={'primary'}>{t('wb.confirmDelete')}</Button>
          </Flexbox>
        </PanelBlock>
      )}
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
