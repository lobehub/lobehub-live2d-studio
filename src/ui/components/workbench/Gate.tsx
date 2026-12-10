import { Button, Flexbox, Text } from '@lobehub/ui';
import { LogIn, LogOut } from 'lucide-react';
import type { ReactNode } from 'react';

import { signInUrl } from '../../../lib/lobehub.ts';
import { t } from '../../i18n.ts';
import { PanelBlock } from '../PanelBlock.tsx';
import type { Workbench } from './useWorkbench.ts';

/** Shows the sign-in state and renders its children only for a signed-in account. */
export function Gate({ children, wb }: { children: ReactNode; wb: Workbench }) {
  const { session, user } = wb;
  if (session === 'loading') return <PanelBlock padding={12}><Text type={'secondary'}>{t('wb.loading')}</Text></PanelBlock>;
  if (session === 'down') return <PanelBlock padding={12}><Text type={'danger'}>{t('wb.unreachable')}</Text></PanelBlock>;
  if (!user) {
    return (
      <PanelBlock gap={12} padding={12}>
        <Text weight={600}>{t('wb.signInTitle')}</Text>
        <Text fontSize={12} type={'secondary'}>{t('wb.signInBody')}</Text>
        <Button block icon={LogIn} id="wb-sign-in" onClick={() => { location.href = signInUrl(location.pathname + location.search); }} variant={'primary'}>
          {t('wb.signIn')}
        </Button>
      </PanelBlock>
    );
  }
  return (
    <PanelBlock data-testid="workbench" gap={12} padding={12}>
      <Flexbox align={'center'} horizontal justify={'space-between'}>
        <Text ellipsis fontSize={12} type={'secondary'}>{t('wb.signedInAs')} {user.name ?? user.email ?? user.id}</Text>
        <Button icon={LogOut} onClick={() => void wb.leave()} size={'small'} title={t('wb.signOut')} variant={'text'} />
      </Flexbox>
      {children}
    </PanelBlock>
  );
}
