import { ActionIcon, Avatar, Block, DropdownMenu, Flexbox, Modal, Skeleton, Tag, Text } from '@lobehub/ui';
import { LobeHub } from '@lobehub/icons';
import { Check, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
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

/** The picture of the work on the stage (a built-in sample or one of the account's works), if it has one. */
function useCurrentThumb(wb: Workbench): string | undefined {
  const { draftId, model, projectId, projectsRev, unsaved } = useSnapshot();
  const [samples, setSamples] = useState<SampleEntry[]>([]);
  const [items, setItems] = useState<ProjectRow[]>([]);
  const usable = !!wb.user && wb.ready;
  useEffect(() => { void fetchSamples().then(setSamples, () => setSamples([])); }, []);
  useEffect(() => { if (usable) void listProjects().then(setItems, () => setItems([])); }, [usable, projectsRev]);
  const id = projectId ?? draftId ?? undefined;
  if (id) return items.find((p) => p.id === id)?.thumb ? projectFileUrl(id, 'thumb.png') : undefined;
  return !unsaved ? samples.find((x) => x.id === model?.name)?.thumb : undefined;
}

/** The brand header (logo, theme, GitHub) with the generate dialog, which other panels can open. */
export function ProjectSwitcher({ actions, onAiSplit, wb }: { actions?: ReactNode; onAiSplit: (url: string) => void; wb: Workbench }) {
  const [dialog, setDialog] = useState<'generate' | null>(null);
  const thumb = useCurrentThumb(wb);
  useEffect(() => {
    const on = () => setDialog('generate');
    window.addEventListener('studio:newwork', on);
    return () => window.removeEventListener('studio:newwork', on);
  }, []);
  return (
    <>
      <PanelBlock align={'center'} gap={8} horizontal padding={12}>
        {thumb ? <Avatar avatar={thumb} data-testid="brand-avatar" shape={'square'} size={28} /> : <LobeHub.Color size={22} />}
        <Text fontSize={15} style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap' }} weight={600}>{t('title')}</Text>
        {actions}
      </PanelBlock>
      <GenerateModal onAiSplit={onAiSplit} onClose={() => setDialog(null)} open={dialog === 'generate'} wb={wb} />
    </>
  );
}

/**
 * The works tab: the selected work in full at the top, then every work on the account (and the built-in ones) as a list. Picking
 * a row opens it on the stage; every other tab edits that work.
 */
export function WorksPane({ onPicked, wb }: { onPicked?: () => void; wb: Workbench }) {
  const studio = useStudio();
  const { draftId, lang, model, projectId, projectName, projectsRev, unsaved } = useSnapshot();
  const [items, setItems] = useState<ProjectRow[]>([]);
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [samples, setSamples] = useState<SampleEntry[]>([]);
  const [renaming, setRenaming] = useState<ProjectRow | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; label: string } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const usable = !!wb.user && wb.ready;

  useEffect(() => { void fetchSamples().then(setSamples, () => setSamples([])); }, []);
  const load = useCallback(() => {
    const p = listProjects().then(setItems, () => setItems([]));
    const d = listDrafts().then(setDrafts, () => setDrafts([]));
    void Promise.all([p, d]).then(() => setLoaded(true));
  }, []);
  useEffect(() => { if (usable) load(); }, [usable, load, projectsRev]);

  const ids = new Set(items.map((p) => p.id));
  const pending = new Set(drafts.filter((d) => ids.has(d.id)).map((d) => d.id));
  const loose = drafts.filter((d) => !ids.has(d.id));
  const currentId = projectId ?? draftId ?? undefined;
  // a sample on the stage is only a preview until it is edited: it is neither a work nor a draft
  const isSample = !projectId && !draftId && !unsaved && samples.some((x) => x.id === model?.name);
  const mine = [
    ...items.map((p) => ({ at: pending.has(p.id) ? (drafts.find((d) => d.id === p.id)?.updatedAt ?? p.updatedAt) : p.updatedAt, label: p.name, thumb: p.thumb ? projectFileUrl(p.id, 'thumb.png') : undefined, value: p.id })),
    ...loose.map((d) => ({ at: d.updatedAt, label: d.name, thumb: undefined as string | undefined, value: d.id })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1));
  const builtin = samples.map((x) => ({ label: lang === 'zh' && x.nameZh ? x.nameZh : x.name, tag: t('sw.sample'), thumb: x.thumb, value: `${BUILTIN}${x.id}` }));
  const currentValue = currentId && mine.some((o) => o.value === currentId) ? currentId : isSample ? `${BUILTIN}${model?.name}` : undefined;
  const sampleNow = isSample ? samples.find((x) => x.id === model?.name) : undefined;
  const title = sampleNow ? (lang === 'zh' && sampleNow.nameZh ? sampleNow.nameZh : sampleNow.name) : projectName || model?.name || t('sw.untitled');
  const cur = items.find((p) => p.id === currentId) ?? null;
  const currentThumb = sampleNow?.thumb ?? mine.find((o) => o.value === currentValue)?.thumb;

  const choose = (id: string) => {
    if (id.startsWith(BUILTIN)) { void studio.loadSample(id.slice(BUILTIN.length)); onPicked?.(); return; }
    if (id === currentId) return;
    const p = items.find((x) => x.id === id);
    void (p ? (pending.has(id) ? studio.openDraft(id, true) : studio.openProject(id)) : studio.openDraft(id));
    onPicked?.();
  };

  const avatar = (name: string, thumb: string | undefined, size: number) => thumb
    ? <Avatar avatar={thumb} shape={'square'} size={size} title={name} />
    : <span aria-hidden style={{ alignItems: 'center', background: 'var(--lobe-color-fill-secondary, rgba(128,128,128,.16))', borderRadius: 4, display: 'inline-flex', flex: 'none', fontSize: size / 2, fontWeight: 600, height: size, justifyContent: 'center', width: size }}>{name.slice(0, 1).toUpperCase()}</span>;

  const row = (o: { label: string; tag?: string; thumb?: string; value: string }, own = false) => (
    <Block
      align={'center'}
      clickable
      data-testid="work-row"
      gap={8}
      horizontal
      key={o.value}
      onClick={() => choose(o.value)}
      padding={6}
      variant={o.value === currentValue ? 'filled' : 'borderless'}
    >
      {avatar(o.label, o.thumb, 28)}
      <Text ellipsis style={{ flex: 1, minWidth: 0 }}>{o.label}</Text>
      {o.tag && <Tag size={'small'}>{o.tag}</Tag>}
      {o.value === currentValue && <Check size={14} />}
      {own && (
        <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex', flex: 'none' }}>
          <DropdownMenu
            items={[
              ...(items.some((p) => p.id === o.value) ? [{ icon: Pencil, key: 'rename', label: t('proj.rename'), onClick: () => setRenaming(items.find((p) => p.id === o.value) ?? null) }] : []),
              { danger: true, icon: Trash2, key: 'delete', label: t('wb.delete'), onClick: () => setDeleting({ id: o.value, label: o.label }) },
            ]}
            placement={'bottomRight'}
          >
            <ActionIcon aria-label={t('art.more')} data-testid="work-more" icon={MoreHorizontal} size={'small'} />
          </DropdownMenu>
        </span>
      )}
    </Block>
  );

  return (
    <>
      <PanelBlock data-testid="work-current" gap={10} padding={12}>
        <Flexbox align={'center'} gap={12} horizontal>
          {avatar(title, currentThumb, 64)}
          <Text data-testid="work-select" style={{ flex: 1, minWidth: 0, wordBreak: 'break-word' }} weight={600}>{title}</Text>
          {cur && (
            <ActionIcon aria-label={t('proj.rename')} icon={Pencil} onClick={() => setRenaming(cur)} size={'small'} title={t('proj.rename')} />
          )}
        </Flexbox>
      </PanelBlock>
      {usable ? (
        <>
          <PanelBlock gap={4} padding={8}>
            <Text fontSize={12} style={{ paddingInline: 4 }} type={'secondary'} weight={600}>{t('sw.mine')}</Text>
            {!loaded ? (
              <Flexbox data-testid="works-skeleton" gap={4}>
                {[0, 1, 2].map((i) => (
                  <Flexbox align={'center'} gap={8} horizontal key={i} style={{ padding: 6 }}>
                    <Skeleton.Avatar shape={'square'} size={28} />
                    <Skeleton.Text rows={1} width={'70%'} />
                  </Flexbox>
                ))}
              </Flexbox>
            ) : mine.length > 0 ? mine.map((o) => row({ ...o, tag: undefined }, true)) : <Text fontSize={12} style={{ paddingInline: 4 }} type={'secondary'}>{t('sw.none')}</Text>}
          </PanelBlock>
          {builtin.length > 0 && (
            <PanelBlock gap={4} padding={8}>
              <Text fontSize={12} style={{ paddingInline: 4 }} type={'secondary'} weight={600}>{t('sw.builtin')}</Text>
              {builtin.map((o) => row(o))}
            </PanelBlock>
          )}
        </>
      ) : null}
      <Modal
        cancelText={t('art.cancel')}
        okButtonProps={{ danger: true }}
        okText={t('wb.confirmDelete')}
        onCancel={() => setDeleting(null)}
        onOk={async () => {
          const d = deleting;
          setDeleting(null);
          if (!d) return;
          await (ids.has(d.id) ? studio.removeProject(d.id) : studio.removeDraft(d.id)).catch((e: Error) => studio.say(e.message));
        }}
        open={deleting !== null}
        title={t('proj.deleteAsk')}
        width={360}
      >
        <Flexbox gap={8}>
          <Text ellipsis weight={600}>{deleting?.label}</Text>
          <Text fontSize={13} type={'danger'}>{t('proj.deleteWarn')}</Text>
        </Flexbox>
      </Modal>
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
