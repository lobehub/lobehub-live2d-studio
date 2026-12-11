import { Button, DropdownMenu, Flexbox, Tag, Text } from '@lobehub/ui';
import { History, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { type DraftRow, listDrafts, listProjects, type ProjectRow, projectFileUrl, renameProject } from '../../../lib/projects.ts';
import { t } from '../../i18n.ts';
import { useSnapshot, useStudio } from '../../store.tsx';
import { NameModal } from '../NameModal.tsx';
import { VersionsModal } from './VersionsModal.tsx';
import { PanelBlock } from '../PanelBlock.tsx';
import { Gate } from './Gate.tsx';
import type { Workbench } from './useWorkbench.ts';

function ago(iso: string): string {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (m < 1) return t('wb.justNow');
  if (m < 60) return t('wb.minutesAgo').replace('{n}', String(m));
  const h = Math.floor(m / 60);
  return h < 24 ? t('wb.hoursAgo').replace('{n}', String(h)) : t('wb.daysAgo').replace('{n}', String(Math.floor(h / 24)));
}

/** The Live2D models saved on the account: a compact card per model with its picture on the left, so many fit at once. */
function Projects() {
  const studio = useStudio();
  const { draftId, projectId, projectsRev } = useSnapshot();
  const [items, setItems] = useState<ProjectRow[] | null>(null);
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [error, setError] = useState('');
  const [renaming, setRenaming] = useState<ProjectRow | null>(null);
  const [versionsOf, setVersionsOf] = useState<ProjectRow | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const load = useCallback(() => {
    setError('');
    listProjects().then(setItems, (e: Error) => { setError(e.message); setItems([]); });
    listDrafts().then(setDrafts, () => setDrafts([]));
  }, []);
  useEffect(() => { load(); }, [load, projectsRev]);

  if (items === null) return <Text fontSize={12} type={'secondary'}>{t('proj.loading')}</Text>;

  // a draft stored under a saved work's id is that work's unsaved edit, not another work: it is shown inside the work
  const projectIds = new Set(items.map((p) => p.id));
  const pending = new Map(drafts.filter((d) => projectIds.has(d.id)).map((d) => [d.id, d]));
  const loose = drafts.filter((d) => !projectIds.has(d.id));
  const currentProject = items.find((p) => p.id === projectId) ?? null;
  const currentLoose = currentProject ? null : loose.find((d) => d.id === draftId) ?? null;
  const others = [
    ...items.filter((p) => p.id !== currentProject?.id).map((p) => ({ at: p.updatedAt, draft: null as DraftRow | null, project: p as ProjectRow | null })),
    ...loose.filter((d) => d.id !== currentLoose?.id).map((d) => ({ at: d.updatedAt, draft: d as DraftRow | null, project: null as ProjectRow | null })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1));

  const thumb = (id: string, has: boolean, version: number | undefined, draft: boolean, h: number, w: number) => (
    <div style={{ background: '#fff', borderRadius: 6, flex: 'none', height: h, overflow: 'hidden', width: w }}>
      {has && <img alt="" loading="lazy" src={projectFileUrl(id, 'thumb.png', version, draft || undefined)} style={{ height: '100%', objectFit: 'cover', objectPosition: 'top', width: '100%' }} />}
    </div>
  );
  const drop = (id: string) => void studio.removeDraft(id).catch((e: Error) => studio.say(e.message));

  /** one saved work; `current` marks the one on the canvas (its versions are listed right under it) */
  const projectRow = (p: ProjectRow, current: boolean) => {
    const d = pending.get(p.id);
    return (
      <PanelBlock data-current={current || undefined} data-project={p.id} gap={6} key={p.id} padding={8}>
        <Flexbox align={'center'} gap={10} horizontal>
          {thumb(p.id, !!p.thumb, p.version, false, 64, 48)}
          <Flexbox flex={1} gap={2} style={{ minWidth: 0 }}>
            <Text ellipsis weight={600}>{p.name}</Text>
            <Text fontSize={12} type={'secondary'}>{t('proj.meta').replace('{n}', String(p.parts)).replace('{ago}', ago(p.updatedAt))} · v{p.version}</Text>
            {current && <Text fontSize={12} type={'success'}>{t('proj.current')}</Text>}
          </Flexbox>
          {!current && <Button data-testid={`open-${p.id}`} onClick={() => void studio.openProject(p.id)} size={'small'} variant={'primary'}>{t('proj.open')}</Button>}
          <DropdownMenu
            items={[
              ...(current ? [] : [{ icon: History, key: 'versions', label: t('ver.history'), onClick: () => setVersionsOf(p) }]),
              { icon: Pencil, key: 'rename', label: t('proj.rename'), onClick: () => setRenaming(p) },
              { type: 'divider' },
              { danger: true, icon: Trash2, key: 'delete', label: t('wb.delete'), onClick: () => setConfirming(p.id) },
            ]}
            placement={'bottomRight'}
          >
            <Button aria-label={t('art.more')} icon={MoreHorizontal} size={'small'} variant={'text'} />
          </DropdownMenu>
        </Flexbox>
        {d && (
          <Flexbox align={'center'} data-draft={d.id} gap={8} horizontal justify={'space-between'}>
            <Text fontSize={12} type={'warning'}>{t(current ? 'draft.currentHint' : 'draft.pendingMeta').replace('{ago}', ago(d.updatedAt))}</Text>
            {!current && (
              <Flexbox gap={4} horizontal>
                <Button data-testid={`resume-${d.id}`} onClick={() => void studio.openDraft(d.id)} size={'small'}>{t('draft.restore')}</Button>
                <Button onClick={() => drop(d.id)} size={'small'} variant={'text'}>{t('draft.discard')}</Button>
              </Flexbox>
            )}
          </Flexbox>
        )}
        {confirming === p.id && (
          <Flexbox align={'center'} data-testid="confirm-delete-project" gap={8} horizontal justify={'flex-end'}>
            <Text fontSize={12}>{t('proj.deleteAsk')}</Text>
            <Button onClick={() => setConfirming(null)} size={'small'}>{t('art.cancel')}</Button>
            <Button danger onClick={async () => { await studio.removeProject(p.id).catch((e: Error) => studio.say(e.message)); setConfirming(null); }} size={'small'} variant={'primary'}>{t('wb.confirmDelete')}</Button>
          </Flexbox>
        )}
      </PanelBlock>
    );
  };

  /** a model that was never saved: one row of the same list, tagged as unsaved */
  const looseRow = (d: DraftRow, current: boolean) => (
    <PanelBlock data-current={current || undefined} data-draft={d.id} gap={6} key={d.id} padding={8}>
      <Flexbox align={'center'} gap={10} horizontal>
        {thumb(d.id, !!d.thumb, undefined, true, 64, 48)}
        <Flexbox flex={1} gap={2} style={{ minWidth: 0 }}>
          <Flexbox align={'center'} gap={6} horizontal>
            <Text ellipsis weight={600}>{d.name}</Text>
            <Tag color={'warning'} size={'small'}>{t('draft.tag')}</Tag>
          </Flexbox>
          <Text fontSize={12} type={'secondary'}>{t('draft.meta').replace('{n}', String(d.parts)).replace('{ago}', ago(d.updatedAt))}</Text>
          {current && <Text fontSize={12} type={'success'}>{t('proj.current')}</Text>}
        </Flexbox>
        {!current && <Button data-testid={`resume-${d.id}`} onClick={() => void studio.openDraft(d.id)} size={'small'} variant={'primary'}>{t('proj.open')}</Button>}
        <Button aria-label={t('wb.delete')} icon={Trash2} onClick={() => drop(d.id)} size={'small'} variant={'text'} />
      </Flexbox>
      {current && <Text fontSize={12} type={'secondary'}>{t('draft.neverSaved')}</Text>}
    </PanelBlock>
  );

  return (
    <Flexbox data-testid="projects" gap={8}>
      {error && <Text type={'danger'}>{error}</Text>}
      {!items.length && !drafts.length && !error && <Text fontSize={12} type={'secondary'}>{t('proj.empty')}</Text>}
      {(currentProject || currentLoose) && (
        <Flexbox data-testid="current-work" gap={6}>
          <Text fontSize={12} type={'secondary'} weight={600}>{t('proj.currentSection')}</Text>
          {currentProject ? projectRow(currentProject, true) : currentLoose && looseRow(currentLoose, true)}
          {currentProject && <Text fontSize={12} type={'secondary'}>{t('proj.versionsHint')}</Text>}
        </Flexbox>
      )}
      {others.length > 0 && (
        <Flexbox gap={6}>
          {(currentProject || currentLoose) && <Text fontSize={12} type={'secondary'} weight={600}>{t('proj.allSection')}</Text>}
          {others.map((o) => (o.project ? projectRow(o.project, false) : o.draft && looseRow(o.draft, false)))}
        </Flexbox>
      )}
      <VersionsModal onClose={() => setVersionsOf(null)} project={versionsOf ? (items.find((x) => x.id === versionsOf.id) ?? versionsOf) : null} />
      <NameModal
        initial={renaming?.name ?? ''}
        onClose={() => setRenaming(null)}
        onOk={async (name) => { const p = renaming; setRenaming(null); if (p) { await renameProject(p.id, name).catch((e: Error) => studio.say(e.message)); load(); } }}
        open={renaming !== null}
        title={t('proj.rename')}
      />
    </Flexbox>
  );
}

export function ProjectsPane({ wb }: { wb: Workbench }) {
  return (
    <Gate wb={wb}>
      <Projects />
    </Gate>
  );
}
