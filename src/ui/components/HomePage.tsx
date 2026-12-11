import { Button, DropdownMenu, Flexbox, Tag, Text } from '@lobehub/ui';
import { History, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { type DraftRow, listDrafts, listProjects, type ProjectRow, projectFileUrl, renameProject } from '../../lib/projects.ts';
import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { NameModal } from './NameModal.tsx';
import { Gate } from './workbench/Gate.tsx';
import { useWorkbench } from './workbench/useWorkbench.ts';
import { VersionsModal } from './workbench/VersionsModal.tsx';

function ago(iso: string): string {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (m < 1) return t('wb.justNow');
  if (m < 60) return t('wb.minutesAgo').replace('{n}', String(m));
  const h = Math.floor(m / 60);
  return h < 24 ? t('wb.hoursAgo').replace('{n}', String(h)) : t('wb.daysAgo').replace('{n}', String(Math.floor(h / 24)));
}

/** A picture, top-aligned so a standing character shows its face. */
function Thumb({ src }: { src: string | null }) {
  return (
    <div style={{ aspectRatio: '3 / 4', background: '#fff', borderRadius: 10, overflow: 'hidden', width: '100%' }}>
      {src && <img alt="" loading="lazy" src={src} style={{ height: '100%', objectFit: 'cover', objectPosition: 'top', width: '100%' }} />}
    </div>
  );
}

/**
 * The first layer: every project on the account as a card. A project is opened from here and edited on the stage; its autosaved
 * draft (the edits not yet saved as a version) comes back with it, so there is one card per project, never a draft beside it.
 */
function Projects() {
  const studio = useStudio();
  const { projectsRev } = useSnapshot();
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

  const ids = new Set(items.map((p) => p.id));
  const pending = new Map(drafts.filter((d) => ids.has(d.id)).map((d) => [d.id, d]));
  const cards = [
    ...items.map((p) => ({ at: pending.get(p.id)?.updatedAt ?? p.updatedAt, draft: null as DraftRow | null, project: p as ProjectRow | null })),
    ...drafts.filter((d) => !ids.has(d.id)).map((d) => ({ at: d.updatedAt, draft: d as DraftRow | null, project: null as ProjectRow | null })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1));

  return (
    <Flexbox data-testid="projects" gap={12}>
      {error && <Text type={'danger'}>{error}</Text>}
      <Text weight={600}>{t('home.count').replace('{n}', String(cards.length))}</Text>
      {!cards.length && !error && <Text fontSize={12} type={'secondary'}>{t('proj.empty')}</Text>}
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(168px, 1fr))' }}>
        {cards.map(({ draft, project }) => {
          const id = (project?.id ?? draft?.id) as string;
          const p = project;
          const d = p ? pending.get(p.id) : draft;
          return (
            <Flexbox data-draft={p ? undefined : id} data-project={p ? id : undefined} gap={6} key={id}>
              <div
                data-testid={p ? `open-${id}` : `resume-${id}`}
                onClick={() => void (p ? (d ? studio.openDraft(id, true) : studio.openProject(id)) : studio.openDraft(id))}
                role="button"
                style={{ cursor: 'pointer' }}
                tabIndex={0}
              >
                <Thumb src={p ? (p.thumb ? projectFileUrl(id, 'thumb.png', d ? undefined : p.version, !!d && !!d.thumb) : null) : draft?.thumb ? projectFileUrl(id, 'thumb.png', undefined, true) : null} />
              </div>
              <Flexbox align={'center'} gap={4} horizontal>
                <Text ellipsis style={{ flex: 1, minWidth: 0 }} weight={600}>{p?.name ?? draft?.name}</Text>
                {p ? (
                  <DropdownMenu
                    items={[
                      { icon: History, key: 'versions', label: t('ver.history'), onClick: () => setVersionsOf(p) },
                      { icon: Pencil, key: 'rename', label: t('proj.rename'), onClick: () => setRenaming(p) },
                      { type: 'divider' },
                      { danger: true, icon: Trash2, key: 'delete', label: t('wb.delete'), onClick: () => setConfirming(id) },
                    ]}
                    placement={'bottomRight'}
                  >
                    <Button aria-label={t('art.more')} icon={MoreHorizontal} size={'small'} variant={'text'} />
                  </DropdownMenu>
                ) : (
                  <Button aria-label={t('wb.delete')} icon={Trash2} onClick={() => setConfirming(id)} size={'small'} variant={'text'} />
                )}
              </Flexbox>
              <Text fontSize={12} type={'secondary'}>
                {t('proj.meta').replace('{n}', String(p?.parts ?? draft?.parts)).replace('{ago}', ago(d?.updatedAt ?? p?.updatedAt ?? ''))}{p ? ` · v${p.version}` : ''}
              </Text>
              {(d || !p) && <Tag color={'warning'} size={'small'} style={{ alignSelf: 'flex-start' }}>{p ? t('home.changed') : t('home.draftOnly')}</Tag>}
              {confirming === id && (
                <Flexbox align={'center'} data-testid="confirm-delete-project" gap={6} horizontal wrap={'wrap'}>
                  <Text fontSize={12}>{t('proj.deleteAsk')}</Text>
                  <Button onClick={() => setConfirming(null)} size={'small'}>{t('art.cancel')}</Button>
                  <Button
                    danger
                    onClick={async () => { await (p ? studio.removeProject(id) : studio.removeDraft(id)).catch((e: Error) => studio.say(e.message)); setConfirming(null); }}
                    size={'small'}
                    variant={'primary'}
                  >
                    {t('wb.confirmDelete')}
                  </Button>
                </Flexbox>
              )}
            </Flexbox>
          );
        })}
      </div>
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

/** The home page: start something new, or open a project. It covers the editor until one is chosen. */
export function HomePage() {
  const studio = useStudio();
  const wb = useWorkbench(true);
  const usable = !!wb.user && wb.ready;
  return (
    <div data-testid="home" style={{ background: 'var(--lobe-color-bg-layout, #111)', inset: 0, overflowY: 'auto', position: 'absolute', zIndex: 20 }}>
      <Flexbox gap={20} style={{ margin: '0 auto', maxWidth: 1100, padding: '40px 24px' }}>
        <Text fontSize={20} weight={700}>{t('home.title')}</Text>
        <Button block data-testid="home-start" icon={Plus} onClick={() => studio.startCreating('generate')} size={'large'} style={{ height: 96 }} variant={'primary'}>
          <Flexbox align={'center'} gap={2}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>{t('home.start')}</span>
            <span style={{ fontSize: 12, opacity: 0.8 }}>{t('home.startHint')}</span>
          </Flexbox>
        </Button>
        {usable ? <Projects /> : <Gate wb={wb}><span /></Gate>}
      </Flexbox>
    </div>
  );
}
