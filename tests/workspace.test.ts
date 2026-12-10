import { describe, expect, it } from 'vitest';

import { getWorkspaceHeaders, readOnlyReason, readWorkspaceSlug, setActiveWorkspaceId, stripWorkspace, withWorkspace, workspaceHref } from '../src/lib/workspace.ts';

describe('workspace space in the path', () => {
  it('reads the slug from the first segment and treats app paths as personal', () => {
    expect(readWorkspaceSlug('/acme')).toBe('acme');
    expect(readWorkspaceSlug('/acme/anything')).toBe('acme');
    expect(readWorkspaceSlug('/')).toBeNull();
    expect(readWorkspaceSlug('/api/session')).toBeNull();
    expect(readWorkspaceSlug('/sample/nanobanana/a.png')).toBeNull();
    expect(readWorkspaceSlug('/%E4%B8%AD%E6%96%87')).toBe('中文');
    expect(readWorkspaceSlug('/%E0%A4%A')).toBeNull();
  });
  it('builds and strips the prefix', () => {
    expect(stripWorkspace('/acme/x')).toBe('/x');
    expect(stripWorkspace('/acme')).toBe('/');
    expect(stripWorkspace('/api/session')).toBe('/api/session');
    expect(stripWorkspace('/x')).toBe('/');
    expect(withWorkspace('/', 'acme')).toBe('/acme');
    expect(withWorkspace('/x', 'acme')).toBe('/acme/x');
    expect(withWorkspace('/api/x', null)).toBe('/api/x');
  });
  it('moves a page URL between spaces, keeping the query', () => {
    expect(workspaceHref('https://live2d.lobehub.com/acme?a=1', null)).toBe('https://live2d.lobehub.com/?a=1');
    expect(workspaceHref('https://live2d.lobehub.com/?a=1', 'acme')).toBe('https://live2d.lobehub.com/acme?a=1');
    expect(workspaceHref('https://live2d.lobehub.com/acme', 'other')).toBe('https://live2d.lobehub.com/other');
  });
  it('sends the workspace id header only inside a workspace', () => {
    setActiveWorkspaceId(null);
    expect(getWorkspaceHeaders()).toEqual({});
    setActiveWorkspaceId('ws_1');
    expect(getWorkspaceHeaders()).toEqual({ 'x-workspace-id': 'ws_1' });
    setActiveWorkspaceId(null);
  });
  it('explains why a locked or frozen workspace is read-only', () => {
    const base = { avatar: null, id: 'w', name: 'n', slug: 's' };
    expect(readOnlyReason({ ...base, lockedOut: true })).toBe('locked');
    expect(readOnlyReason({ ...base, frozen: true, lockedOut: false })).toBe('frozen');
    expect(readOnlyReason({ ...base, lockedOut: false })).toBeNull();
    expect(readOnlyReason(null)).toBeNull();
  });
});
