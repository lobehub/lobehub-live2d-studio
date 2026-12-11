import { Button, Flexbox, Modal, Tag, Text } from '@lobehub/ui';
import { ChevronsUpDown, Pencil, Sparkles, Trash2, Upload, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { fetchSamples, type SampleEntry } from '../../lib/samples.ts';
import { type DraftRow, listDrafts, listProjects, type ProjectRow, projectFileUrl, renameProject } from '../../lib/projects.ts';
import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { NameModal } from './NameModal.tsx';
import { PanelBlock } from './PanelBlock.tsx';
import type { Workbench } from './workbench/useWorkbench.ts';

function ago(iso: string): string {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (m < 1) return t('wb.justNow');
  if (m < 60) return t('wb.minutesAgo').replace('{n}', String(m));
  const h = Math.floor(m / 60);
  return h < 24 ? t('wb.hoursAgo').replace('{n}', String(h)) : t('wb.daysAgo').replace('{n}', String(Math.floor(h / 24)));
}

const Thumb = ({ size, src }: { size: number; src: string | null }) => (
  <div style={{ background: '#fff', borderRadius: 6, flex: 'none', height: size * 1.33, overflow: 'hidden', width: size }}>
    {src && <img alt="" loading="lazy" src={src} style={{ height: '100%', objectFit: 'cover', objectPosition: 'top', width: '100%' }} />}
  </div>
);

/**
 * The project being edited, shown at the top of the left panel; its menu switches to another project or starts a new one. Every
 * panel after it edits this project: its autosaved draft is what is on the stage, and its saved versions are in the Settings tab.
 */
export function ProjectSwitcher({ wb }: { wb: Workbench }) {
  const studio = useStudio();
  const { blank, draftId, model, projectId, projectName, projectsRev, unsaved } = useSnapshot();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ProjectRow[]>([]);
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [samples, setSamples] = useState<SampleEntry[]>([]);
  useEffect(() => { void fetchSamples().then(setSamples, () => setSamples([])); }, []);
  const [renaming, setRenaming] = useState<ProjectRow | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const usable = !!wb.user && wb.ready;

  const load = useCallback(() => {
    listProjects().then(setItems, () => setItems([]));
    listDrafts().then(setDrafts, () => setDrafts([]));
  }, []);
  useEffect(() => { if (usable) load(); }, [usable, load, projectsRev, open]);

  const ids = new Set(items.map((p) => p.id));
  const pending = new Map(drafts.filter((d) => ids.has(d.id)).map((d) => [d.id, d]));
  const loose = drafts.filter((d) => !ids.has(d.id));
  const rows = [
    ...items.map((p) => ({ at: pending.get(p.id)?.updatedAt ?? p.updatedAt, draft: null as DraftRow | null, project: p as ProjectRow | null })),
    ...loose.map((d) => ({ at: d.updatedAt, draft: d as DraftRow | null, project: null as ProjectRow | null })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1));
  const currentId = blank ? null : (projectId ?? draftId);
  // a sample on the stage is only a preview until it is edited: it is neither a work nor a draft
  const isSample = !blank && !projectId && !draftId && !unsaved && samples.some((x) => x.id === model?.name);
  const name = blank ? t('sw.untitled') : isSample ? `${t('sw.sample')} · ${model?.name}` : projectName || model?.name || t('sw.untitled');

  const [picking, setPicking] = useState(false);
  const optionStyle = { alignItems: 'flex-start', border: '1px solid var(--lobe-color-border, rgba(128,128,128,.3))', borderRadius: 10, cursor: 'pointer', padding: 12 } as const;
  const create = (
    <Flexbox gap={8}>
      <Text weight={600}>{t('sw.new')}</Text>
      <Flexbox gap={8} horizontal>
        <Flexbox data-testid="new-generate" flex={1} gap={4} onClick={() => { setOpen(false); void studio.startCreating('generate'); }} role="button" style={optionStyle} tabIndex={0}>
          <Wand2 size={18} />
          <Text weight={600}>{t('sw.byGenerate')}</Text>
          <Text fontSize={12} type={'secondary'}>{t('sw.byGenerateHint')}</Text>
        </Flexbox>
        <Flexbox data-testid="new-upload" flex={1} gap={4} onClick={() => { setOpen(false); void studio.startCreating('split').then(() => window.dispatchEvent(new CustomEvent('studio:upload'))); }} role="button" style={optionStyle} tabIndex={0}>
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
            <Button data-testid={`sample-${x.id}`} key={x.id} onClick={() => { setOpen(false); setPicking(false); void studio.loadSample(x.id); }} size={'small'}>{x.name}</Button>
          ))}
        </Flexbox>
      )}
    </Flexbox>
  );

  const content = (
    <Flexbox data-testid="project-list" gap={16}>
      {create}
      <Flexbox gap={4}>
        <Text weight={600}>{t('sw.mine')}</Text>
        {!rows.length && <Text fontSize={12} type={'secondary'}>{t('sw.none')}</Text>}
        <Flexbox gap={4} style={{ maxHeight: 320, overflowY: 'auto' }}>
      {rows.map(({ draft, project }) => {
        const p = project;
        const id = (p?.id ?? draft?.id) as string;
        const d = p ? pending.get(id) : draft;
        const here = id === currentId;
        const src = p ? (p.thumb ? projectFileUrl(id, 'thumb.png', d ? undefined : p.version, !!d && !!d.thumb) : null) : draft?.thumb ? projectFileUrl(id, 'thumb.png', undefined, true) : null;
        return (
          <Flexbox data-current={here || undefined} data-draft={p ? undefined : id} data-project={p ? id : undefined} gap={4} key={id}>
            <Flexbox
              align={'center'}
              data-testid={p ? `open-${id}` : `resume-${id}`}
              gap={8}
              horizontal
              onClick={() => { setOpen(false); if (!here) void (p ? (d ? studio.openDraft(id, true) : studio.openProject(id)) : studio.openDraft(id)); }}
              role="button"
              style={{ background: here ? 'var(--lobe-color-fill-secondary, rgba(128,128,128,.15))' : undefined, borderRadius: 8, cursor: 'pointer', padding: 6 }}
              tabIndex={0}
            >
              <Thumb size={30} src={src} />
              <Flexbox flex={1} gap={1} style={{ minWidth: 0 }}>
                <Flexbox align={'center'} gap={4} horizontal>
                  <Text ellipsis weight={600}>{p?.name ?? draft?.name}</Text>
                  {(d || !p) && <Tag color={'warning'} size={'small'}>{p ? t('home.changed') : t('home.draftOnly')}</Tag>}
                </Flexbox>
                <Text fontSize={11} type={'secondary'}>
                  {t('proj.meta').replace('{n}', String(p?.parts ?? draft?.parts)).replace('{ago}', ago(d?.updatedAt ?? p?.updatedAt ?? ''))}{p ? ` · v${p.version}` : ''}
                </Text>
              </Flexbox>
              {p && <Button aria-label={t('proj.rename')} icon={Pencil} onClick={(e) => { e.stopPropagation(); setRenaming(p); }} size={'small'} variant={'text'} />}
              <Button aria-label={t('wb.delete')} icon={Trash2} onClick={(e) => { e.stopPropagation(); setConfirming(confirming === id ? null : id); }} size={'small'} variant={'text'} />
            </Flexbox>
            {confirming === id && (
              <Flexbox align={'center'} data-testid="confirm-delete-project" gap={6} horizontal justify={'flex-end'}>
                <Text fontSize={12}>{t('proj.deleteAsk')}</Text>
                <Button onClick={() => setConfirming(null)} size={'small'}>{t('art.cancel')}</Button>
                <Button danger onClick={async () => { await (p ? studio.removeProject(id) : studio.removeDraft(id)).catch((e: Error) => studio.say(e.message)); setConfirming(null); }} size={'small'} variant={'primary'}>{t('wb.confirmDelete')}</Button>
              </Flexbox>
            )}
          </Flexbox>
        );
      })}
        </Flexbox>
      </Flexbox>
    </Flexbox>
  );

  if (!usable) return null;
  const cur = items.find((p) => p.id === currentId);
  return (
    <>
      <PanelBlock gap={0} padding={6}>
        <button onClick={() => setOpen(true)} data-testid="project-switcher" style={{ alignItems: 'center', background: 'none', border: 0, color: 'inherit', cursor: 'pointer', display: 'flex', font: 'inherit', gap: 8, padding: 4, textAlign: 'start', width: '100%' }} type="button">
            <Thumb size={30} src={cur?.thumb ? projectFileUrl(cur.id, 'thumb.png', cur.version) : null} />
            <span style={{ flex: 1, lineHeight: 1.3, minWidth: 0 }}>
              <Text ellipsis fontSize={11} type={'secondary'}>{t('sw.title')}</Text>
              <Text ellipsis weight={600}>{name}</Text>
            </span>
            {isSample && <Tag color={'processing'} size={'small'}>{t('sw.sample')}</Tag>}
            {unsaved && <Tag color={'warning'} size={'small'}>{t('draft.tag')}</Tag>}
            <ChevronsUpDown size={14} style={{ opacity: 0.6 }} />
          </button>
        <Modal footer={null} onCancel={() => setOpen(false)} open={open} title={t('sw.title')} width={560}>{content}</Modal>
      </PanelBlock>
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
