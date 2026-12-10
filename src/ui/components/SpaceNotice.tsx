import { Button, Flexbox, Text } from '@lobehub/ui';
import { LogIn } from 'lucide-react';

import { signInUrl } from '../../lib/lobehub.ts';
import { useAccount } from '../account.tsx';
import { t } from '../i18n.ts';
import { PanelBlock } from './PanelBlock.tsx';

/** Covers the page when the workspace in the address cannot be used: not signed in, not a member, or LobeHub unreachable. */
export function SpaceNotice() {
  const { space, switchSpace } = useAccount();
  if (space.status !== 'signin' && space.status !== 'missing' && space.status !== 'unreachable') return null;
  const key = space.status;
  return (
    <Flexbox align={'center'} data-testid={`space-${key}`} justify={'center'} style={{ background: 'color-mix(in srgb, var(--lobe-color-bg-layout, #000) 70%, transparent)', inset: 0, position: 'fixed', zIndex: 1000 }}>
      <PanelBlock gap={12} padding={20} style={{ maxWidth: 380 }}>
        <Text weight={600}>{t(`space.${key}.title`)}</Text>
        <Text type={'secondary'}>{t(`space.${key}.body`)}</Text>
        <Flexbox gap={8}>
          {key === 'signin' && (
            <Button block icon={LogIn} onClick={() => { location.href = signInUrl(location.pathname + location.search); }} variant={'primary'}>{t('account.signIn')}</Button>
          )}
          <Button block onClick={() => switchSpace(null)} variant={key === 'signin' ? 'outline' : 'primary'}>{t('space.backPersonal')}</Button>
        </Flexbox>
      </PanelBlock>
    </Flexbox>
  );
}
