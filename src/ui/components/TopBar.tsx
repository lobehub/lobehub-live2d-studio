import { Button, Flexbox } from '@lobehub/ui';
import { ToggleButton } from './ToggleButton.tsx';
import { Monitor, Moon, RotateCcw, Save, Sun } from 'lucide-react';
import { useState } from 'react';

import { useAccount } from '../account.tsx';
import { NameModal } from './NameModal.tsx';

import type { ThemeMode } from '../themeMode.ts';

const NEXT: Record<ThemeMode, ThemeMode> = { dark: 'system', light: 'dark', system: 'light' };
const ICON = { dark: Moon, light: Sun, system: Monitor } as const;

import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { styles } from '../styles.ts';

export function TopBar() {
  const studio = useStudio();
  const s = useSnapshot();
  const account = useAccount();
  const [naming, setNaming] = useState(false);
  const canSave = !!s.model && !!account.user && !account.readOnly;
  const toggle = (key: 'follow' | 'blink' | 'breath' | 'physics', label: string) => (
    <ToggleButton data-toggle={key} key={key} onClick={() => studio.setToggle(key, !s.toggles[key])} pressed={s.toggles[key]} shape={'round'} size={'small'}>
      {label}
    </ToggleButton>
  );
  return (
    <Flexbox className={styles.top} horizontal>
      {toggle('follow', t('follow'))}
      {toggle('blink', t('blink'))}
      {toggle('breath', t('breath'))}
      {toggle('physics', t('physics'))}
      <ToggleButton data-toggle="mesh" onClick={() => studio.setMesh(!s.mesh)} pressed={s.mesh} shape={'round'} size={'small'}>
        {t('mesh')}
      </ToggleButton>
      <Button data-toggle="bg" icon={ICON[s.themeMode]} onClick={() => studio.setThemeMode(NEXT[s.themeMode])} shape={'round'} size={'small'} title={t('theme')} variant={'outline'}>
        {t('theme')}: {t(`theme.${s.themeMode}`)}
      </Button>
      {canSave && (
        <>
          <Button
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
      <Button data-toggle="view" icon={RotateCcw} onClick={studio.fitView} shape={'round'} size={'small'} variant={'outline'}>
        {t('resetView')}
      </Button>
    </Flexbox>
  );
}
