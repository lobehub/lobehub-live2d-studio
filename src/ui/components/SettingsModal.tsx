import { Flexbox, Modal, Segmented, Text } from '@lobehub/ui';

import type { Lang } from '../i18n.ts';
import { t } from '../i18n.ts';
import type { ThemeMode } from '../themeMode.ts';
import { useSnapshot, useStudio } from '../store.tsx';

const LANGS: { label: string; value: Lang }[] = [
  { label: '中文', value: 'zh' },
  { label: '日本語', value: 'ja' },
  { label: 'English', value: 'en' },
];

/** The studio's own settings: the interface language and the light or dark theme. */
export function SettingsModal({ onClose, open }: { onClose: () => void; open: boolean }) {
  const studio = useStudio();
  const s = useSnapshot();
  return (
    <Modal footer={null} onCancel={onClose} open={open} title={t('settings.title')} width={400}>
      <Flexbox data-testid="settings" gap={16}>
        <Flexbox gap={6}>
          <Text fontSize={12} type={'secondary'}>{t('settings.language')}</Text>
          <Segmented block id="lang" onChange={(v) => studio.setLanguage(v as Lang)} options={LANGS} value={s.lang} />
        </Flexbox>
        <Flexbox gap={6}>
          <Text fontSize={12} type={'secondary'}>{t('theme')}</Text>
          <Segmented
            block
            id="theme"
            onChange={(v) => studio.setThemeMode(v as ThemeMode)}
            options={[{ label: t('theme.system'), value: 'system' }, { label: t('theme.light'), value: 'light' }, { label: t('theme.dark'), value: 'dark' }]}
            value={s.themeMode}
          />
        </Flexbox>
      </Flexbox>
    </Modal>
  );
}
