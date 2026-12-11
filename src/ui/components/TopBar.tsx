import { Button, DropdownMenu, Flexbox } from '@lobehub/ui';
import { ToggleButton } from './ToggleButton.tsx';
import { Camera, Check, ChevronDown, FileArchive, FileJson, FolderInput, ImagePlus, Images, Layers, ScanFace, Wand2, Moon, Store, RotateCcw, Save, Sun } from 'lucide-react';
import { useState } from 'react';

import { useAccount } from '../account.tsx';
import { NameModal } from './NameModal.tsx';
import { WorkshopModal } from './workshop/WorkshopModal.tsx';

import type { ThemeMode } from '../themeMode.ts';

const NEXT: Record<ThemeMode, ThemeMode> = { dark: 'light', light: 'dark' };
const ICON = { dark: Moon, light: Sun } as const;

import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { styles } from '../styles.ts';

export function TopBar() {
  const studio = useStudio();
  const s = useSnapshot();
  const account = useAccount();
  const [naming, setNaming] = useState(false);
  const [workshop, setWorkshop] = useState(false);
  const canSave = !!s.model && !!account.user && !account.readOnly;
  const KEYS = ['follow', 'blink', 'breath', 'physics'] as const;
  const on = KEYS.filter((k) => s.toggles[k]).length;
  return (
    <Flexbox className={styles.top} horizontal>
      <DropdownMenu
        items={KEYS.map((k) => ({ closeOnClick: false, key: k, label: (<span aria-checked={s.toggles[k]} role="menuitemcheckbox" style={{ alignItems: 'center', display: 'flex', gap: 24, justifyContent: 'space-between', minWidth: 140 }}><span>{t(k)}</span><span style={{ display: 'inline-flex', width: 14 }}>{s.toggles[k] && <Check size={14} />}</span></span>), onClick: () => studio.setToggle(k, !s.toggles[k]) }))}
        placement={'bottomLeft'}
      >
        <Button data-testid="behaviors" shape={'round'} size={'small'} variant={'outline'}>
          {t('behaviors')} {on}/{KEYS.length} <ChevronDown size={12} />
        </Button>
      </DropdownMenu>
      <DropdownMenu
        items={[
          { icon: <Wand2 size={14} />, key: 'ai', label: t('split.pick'), onClick: () => document.getElementById('ai-input')?.click() },
          { icon: <ImagePlus size={14} />, key: 'upload', label: t('upload'), onClick: () => document.getElementById('file-input')?.click() },
          { icon: <Images size={14} />, key: 'layered', label: t('importLayered'), onClick: () => document.getElementById('layered-input')?.click() },
          { type: 'divider' },
          { disabled: !s.model, icon: <ScanFace size={14} />, key: 'inspector', label: t('inspector'), onClick: studio.openInspector },
          { disabled: !s.model, icon: <FileJson size={14} />, key: 'json', label: t('exportJson'), onClick: studio.exportJson },
          { disabled: !s.model, icon: <FileArchive size={14} />, key: 'zip', label: t('exportZip'), onClick: () => void studio.exportZip() },
        ]}
        placement={'bottomLeft'}
      >
        <Button data-testid="io-menu" icon={FolderInput} shape={'round'} size={'small'} title={t('source')} variant={'outline'}>
          <ChevronDown size={12} />
        </Button>
      </DropdownMenu>
      <ToggleButton data-toggle="mesh" onClick={() => studio.setMesh(!s.mesh)} pressed={s.mesh} shape={'round'} size={'small'}>
        {t('meshBtn')}
      </ToggleButton>
      <Button data-testid="stage-bg" icon={Layers} onClick={studio.cycleStageBg} shape={'round'} size={'small'} title={t('stageBg')} variant={'outline'}>
        {t(`stageBg.${s.stageBg}`)}
      </Button>
      <Button data-toggle="bg" icon={ICON[s.themeMode]} onClick={() => studio.setThemeMode(NEXT[s.themeMode])} shape={'round'} size={'small'} title={t('theme')} variant={'outline'}>
        {t('theme')}: {t(`theme.${s.themeMode}`)}
      </Button>
      {canSave && (
        <>
          <Button
            data-primary={s.unsaved ? '' : undefined}
            data-testid="save-project"
            disabled={!!s.saving}
            icon={Save}
            loading={!!s.saving}
            onClick={() => (s.projectId ? void studio.saveProject(s.projectName || s.model!.name) : setNaming(true))}
            shape={'round'}
            size={'small'}
            title={s.projectId ? t('proj.update') : t('proj.save')}
            variant={s.unsaved ? 'primary' : 'outline'}
          >
            {s.saving ? t('proj.saving').replace('{done}', String(s.saving.done)).replace('{total}', String(s.saving.total)) : s.projectId ? t('proj.updateShort') : t('proj.saveShort')}
          </Button>
          <NameModal busy={!!s.saving} initial={s.model!.name} note onClose={() => setNaming(false)} onOk={(name, note) => { void studio.saveProject(name, note).then((ok) => ok && setNaming(false)); }} open={naming} title={t('proj.save')} />
        </>
      )}
      <Button data-testid="workshop-open" icon={Store} onClick={() => setWorkshop(true)} shape={'round'} size={'small'} variant={'outline'}>
        {t('ws.open')}
      </Button>
      <WorkshopModal onClose={() => setWorkshop(false)} open={workshop} />
      <Button data-testid="snapshot" disabled={!s.model} icon={Camera} onClick={() => void studio.takeSnapshot()} shape={'round'} size={'small'} variant={'outline'}>
        {t('snapshot')}
      </Button>
      <Button data-toggle="view" icon={RotateCcw} onClick={studio.fitView} shape={'round'} size={'small'} variant={'outline'}>
        {t('resetView')}
      </Button>
    </Flexbox>
  );
}
