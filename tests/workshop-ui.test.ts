import { describe, expect, it } from 'vitest';

import { canWithdraw, parseTags, showsReason, statusLabelKey, statusTone, tagsError, validateReport, validateSubmission, type SubmitForm } from '../src/ui/workshop.ts';
import { workshopEn, workshopJa, workshopZh } from '../src/ui/workshopStrings.ts';

const ok: SubmitForm = { agreed: true, description: '', name: 'Aya', original: true, projectId: 'prj_abc', tags: 'a, b', termsVersion: 'v1', version: null };

describe('workshop states', () => {
  it('every server status has a label in both languages', () => {
    for (const s of ['pending', 'needs_changes', 'rejected', 'published', 'taken_down', 'withdrawn']) {
      expect(workshopZh[statusLabelKey(s)]).toBeTruthy();
      expect(workshopEn[statusLabelKey(s)]).toBeTruthy();
      expect(workshopJa[statusLabelKey(s)]).toBeTruthy();
    }
    expect(statusLabelKey('weird')).toBe('ws.status.unknown');
    expect(statusTone('published')).toBe('success');
    expect(statusTone('weird')).toBe('default');
  });
  it('shows a reason only where it explains a decision, and allows withdrawing only what is still alive', () => {
    expect(showsReason('rejected', 'blurry')).toBe(true);
    expect(showsReason('needs_changes', '  ')).toBe(false);
    expect(showsReason('published', 'x')).toBe(false);
    expect(canWithdraw('pending')).toBe(true);
    expect(canWithdraw('published')).toBe(true);
    expect(canWithdraw('withdrawn')).toBe(false);
    expect(canWithdraw('taken_down')).toBe(false);
  });
  it('has zh and en text for every key the zh dictionary has', () => {
    for (const k of Object.keys(workshopZh)) expect(workshopEn[k], k).toBeTruthy();
  });
});

describe('tags', () => {
  it('splits on commas of any width, lower-cases and drops repeats and blanks', () => {
    expect(parseTags('Girl, 原创，Girl、 casual\n  daily  life ;')).toEqual(['girl', '原创', 'casual', 'daily life']);
    expect(parseTags('  ,, ')).toEqual([]);
  });
  it('limits count and length like the server', () => {
    expect(tagsError(parseTags('a,b,c,d,e,f,g,h'))).toBeNull();
    expect(tagsError(parseTags('a,b,c,d,e,f,g,h,i'))).toBe('ws.err.tagCount');
    expect(tagsError(['x'.repeat(25)])).toBe('ws.err.tagLen');
  });
});

describe('submission form', () => {
  it('passes a complete form', () => expect(validateSubmission(ok)).toBeNull());
  it('names the first missing piece', () => {
    expect(validateSubmission({ ...ok, projectId: '' })).toBe('ws.err.project');
    expect(validateSubmission({ ...ok, name: '   ' })).toBe('ws.err.name');
    expect(validateSubmission({ ...ok, name: 'x'.repeat(61) })).toBe('ws.err.nameLong');
    expect(validateSubmission({ ...ok, description: 'x'.repeat(1001) })).toBe('ws.err.descLong');
    expect(validateSubmission({ ...ok, tags: 'a,b,c,d,e,f,g,h,i' })).toBe('ws.err.tagCount');
    expect(validateSubmission({ ...ok, termsVersion: null })).toBe('ws.err.termsMissing');
    expect(validateSubmission({ ...ok, original: false })).toBe('ws.err.original');
    expect(validateSubmission({ ...ok, agreed: false })).toBe('ws.err.agree');
  });
});

describe('report form', () => {
  it('needs a reason of 10 characters, and a contact from visitors', () => {
    expect(validateReport({ contact: '', reason: 'short', signedIn: true })).toBe('ws.err.reasonShort');
    expect(validateReport({ contact: '', reason: 'long enough reason', signedIn: true })).toBeNull();
    expect(validateReport({ contact: ' ', reason: 'long enough reason', signedIn: false })).toBe('ws.err.contact');
    expect(validateReport({ contact: 'a@b.c', reason: 'long enough reason', signedIn: false })).toBeNull();
  });
});
