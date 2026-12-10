import { Button, Flexbox } from '@lobehub/ui';
import { ToggleButton } from './ToggleButton.tsx';
import { Moon, RotateCcw, Sun } from 'lucide-react';

import { t } from '../i18n.ts';
import { useSnapshot, useStudio } from '../store.tsx';
import { styles } from '../styles.ts';

export function TopBar() {
  const studio = useStudio();
  const s = useSnapshot();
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
      <Button data-toggle="bg" icon={s.theme === 'dark' ? Moon : Sun} onClick={() => studio.setTheme(s.theme === 'dark' ? 'light' : 'dark')} shape={'round'} size={'small'} variant={'outline'}>
        {t('theme')}: {t(`theme.${s.theme}`)}
      </Button>
      <Button data-toggle="view" icon={RotateCcw} onClick={studio.fitView} shape={'round'} size={'small'} variant={'outline'}>
        {t('resetView')}
      </Button>
    </Flexbox>
  );
}
