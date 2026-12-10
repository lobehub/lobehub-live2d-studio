import { Avatar, Flexbox, Popover, Text } from '@lobehub/ui';
import { Check, ChevronsUpDown, LogIn, LogOut, RefreshCw, Settings } from 'lucide-react';
import { useState } from 'react';

import { signInUrl } from '../../lib/lobehub.ts';
import { readOnlyReason, type Workspace } from '../../lib/workspace.ts';
import { useAccount } from '../account.tsx';
import { t } from '../i18n.ts';
import { SettingsModal } from './SettingsModal.tsx';

const row = { alignItems: 'center', background: 'transparent', border: 0, borderRadius: 6, color: 'inherit', cursor: 'pointer', display: 'flex', font: 'inherit', gap: 8, padding: '6px 8px', textAlign: 'left', width: '100%' } as const;

function Row({ active, hint, icon, image, name, onClick }: { active?: boolean; hint?: string; icon?: React.ReactNode; image?: string | null; name: string; onClick: () => void }) {
  return (
    <button aria-current={active || undefined} data-space={name} onClick={onClick} style={row} type="button">
      {icon ?? <Avatar avatar={image ?? undefined} shape={'square'} size={20} title={name} />}
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
      {hint && <Text fontSize={12} type={'secondary'}>{hint}</Text>}
      {active && <Check size={14} />}
    </button>
  );
}

/**
 * The one place for who and where you are, at the bottom of the left panel: the account, the personal space or LobeHub workspace the
 * studio works in, settings and sign-out. Switching space reloads the studio in it, so nothing from the old space carries over.
 */
export function AccountMenu() {
  const account = useAccount();
  const { space, user, workspaces, workspacesError } = account;
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const current: Workspace | null = space.status === 'ready' ? space.workspace : null;
  const name = user?.name ?? user?.email ?? t('account.guest');
  const spaceName = current?.name ?? t('account.personal');

  const content = (
    <Flexbox data-testid="account-menu" gap={2} style={{ width: 276 }}>
      {user ? (
        <>
          <Flexbox style={{ padding: '4px 8px' }}>
            <Text ellipsis weight={600}>{name}</Text>
            {user.name && user.email && <Text ellipsis fontSize={12} type={'secondary'}>{user.email}</Text>}
          </Flexbox>
          <Text fontSize={12} style={{ padding: '6px 8px 2px' }} type={'secondary'}>{t('account.workspaces')}</Text>
          <Row active={!current} image={user.image} name={t('account.personal')} onClick={() => { setOpen(false); account.switchSpace(null); }} />
          {workspacesError && (
            <Flexbox data-testid="workspaces-error" gap={4} style={{ padding: '2px 8px' }}>
              <Text fontSize={12} type={'danger'}>{t('account.workspacesFailed')}</Text>
              <Text fontSize={11} type={'secondary'}>{workspacesError}</Text>
              <Row icon={<RefreshCw size={14} />} name={t('account.retry')} onClick={account.retryWorkspaces} />
            </Flexbox>
          )}
          {workspaces.map((w) => (
            <Row active={current?.id === w.id} hint={readOnlyReason(w) ? t('account.readOnly') : undefined} image={w.avatar} key={w.id} name={w.name} onClick={() => { setOpen(false); account.switchSpace(w.slug); }} />
          ))}
        </>
      ) : (
        <Row icon={<LogIn size={16} />} name={t('account.signIn')} onClick={() => { location.href = signInUrl(location.pathname + location.search); }} />
      )}
      <div role="separator" style={{ borderTop: '1px solid var(--lobe-color-border, rgba(128,128,128,.25))', margin: '4px 0' }} />
      <Row icon={<Settings size={16} />} name={t('account.settings')} onClick={() => { setOpen(false); setSettings(true); }} />
      {user && <Row icon={<LogOut size={16} />} name={t('account.signOut')} onClick={() => { setOpen(false); void account.signOutNow(); }} />}
    </Flexbox>
  );

  return (
    <>
      <Popover content={content} onOpenChange={setOpen} open={open} placement={'topLeft'} trigger={'click'}>
        <button aria-label={`${name} · ${spaceName}`} data-testid="account-trigger" style={{ ...row, gap: 8, padding: '5px 8px' }} type="button">
          {user ? <Avatar avatar={user.image ?? undefined} shape={'circle'} size={26} title={name} /> : <Settings size={16} />}
          <span style={{ flex: 1, lineHeight: 1.25, minWidth: 0 }}>
            <Text ellipsis fontSize={13} weight={600}>{user ? name : t('account.settings')}</Text>
            {user && <Text ellipsis fontSize={11} type={'secondary'}>{spaceName}</Text>}
          </span>
          <ChevronsUpDown size={14} style={{ opacity: 0.6 }} />
        </button>
      </Popover>
      <SettingsModal onClose={() => setSettings(false)} open={settings} />
    </>
  );
}
