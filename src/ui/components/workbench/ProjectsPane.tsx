import { Button, DropdownMenu, Flexbox, Text } from '@lobehub/ui';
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
  const { projectId, projectsRev } = useSnapshot();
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
  return (
    <Flexbox data-testid="projects" gap={8}>
      {error && <Text type={'danger'}>{error}</Text>}
      {drafts.length > 0 && (
        <Flexbox data-testid="drafts" gap={6}>
          <Text fontSize={12} type={'secondary'} weight={600}>{t('draft.title')}</Text>
          {drafts.map((d) => (
            <PanelBlock data-draft={d.id} gap={6} key={d.id} padding={8}>
              <Flexbox align={'center'} gap={10} horizontal>
                <div style={{ background: '#fff', borderRadius: 6, flex: 'none', height: 56, overflow: 'hidden', width: 42 }}>
                  {d.thumb && <img alt="" loading="lazy" src={projectFileUrl(d.id, 'thumb.png', undefined, true)} style={{ height: '100%', objectFit: 'cover', objectPosition: 'top', width: '100%' }} />}
                </div>
                <Flexbox flex={1} gap={2} style={{ minWidth: 0 }}>
                  <Text ellipsis weight={600}>{d.name}</Text>
                  <Text fontSize={12} type={'secondary'}>{t('draft.meta').replace('{n}', String(d.parts)).replace('{ago}', ago(d.updatedAt))}</Text>
                </Flexbox>
                <Button data-testid={`resume-${d.id}`} onClick={() => void studio.openDraft(d.id)} size={'small'} variant={'primary'}>{t('draft.resume')}</Button>
                <Button aria-label={t('wb.delete')} icon={Trash2} onClick={() => void studio.removeDraft(d.id).catch((e: Error) => studio.say(e.message))} size={'small'} variant={'text'} />
              </Flexbox>
            </PanelBlock>
          ))}
        </Flexbox>
      )}
      {!items.length && !drafts.length && !error && <Text fontSize={12} type={'secondary'}>{t('proj.empty')}</Text>}
      {items.map((p) => (
        <PanelBlock data-project={p.id} data-current={p.id === projectId || undefined} gap={6} key={p.id} padding={8}>
          <Flexbox align={'center'} gap={10} horizontal>
            <div style={{ background: '#fff', borderRadius: 6, flex: 'none', height: 64, overflow: 'hidden', width: 48 }}>
              {p.thumb && <img alt="" loading="lazy" src={projectFileUrl(p.id, 'thumb.png', p.version)} style={{ height: '100%', objectFit: 'cover', objectPosition: 'top', width: '100%' }} />}
            </div>
            <Flexbox flex={1} gap={2} style={{ minWidth: 0 }}>
              <Text ellipsis weight={600}>{p.name}</Text>
              <Text fontSize={12} type={'secondary'}>{t('proj.meta').replace('{n}', String(p.parts)).replace('{ago}', ago(p.updatedAt))} · v{p.version}</Text>
              {p.id === projectId && <Text fontSize={12} type={'success'}>{t('proj.current')}</Text>}
            </Flexbox>
            <Button data-testid={`open-${p.id}`} onClick={() => void studio.openProject(p.id)} size={'small'} variant={'primary'}>{t('proj.open')}</Button>
            <DropdownMenu
              items={[
                { icon: History, key: 'versions', label: t('ver.history'), onClick: () => setVersionsOf(p) },
                { icon: Pencil, key: 'rename', label: t('proj.rename'), onClick: () => setRenaming(p) },
                { type: 'divider' },
                { danger: true, icon: Trash2, key: 'delete', label: t('wb.delete'), onClick: () => setConfirming(p.id) },
              ]}
              placement={'bottomRight'}
            >
              <Button aria-label={t('art.more')} icon={MoreHorizontal} size={'small'} variant={'text'} />
            </DropdownMenu>
          </Flexbox>
          {confirming === p.id && (
            <Flexbox align={'center'} data-testid="confirm-delete-project" gap={8} horizontal justify={'flex-end'}>
              <Text fontSize={12}>{t('proj.deleteAsk')}</Text>
              <Button onClick={() => setConfirming(null)} size={'small'}>{t('art.cancel')}</Button>
              <Button danger onClick={async () => { await studio.removeProject(p.id).catch((e: Error) => studio.say(e.message)); setConfirming(null); }} size={'small'} variant={'primary'}>{t('wb.confirmDelete')}</Button>
            </Flexbox>
          )}
        </PanelBlock>
      ))}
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
