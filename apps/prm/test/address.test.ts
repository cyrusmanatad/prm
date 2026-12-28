import { expect, test } from 'vitest';
import { addressAfterEnd } from '../src/app/after-end';
import { entrySearch } from '../src/features/session';
import { isWorkspaceId, safeReturnPath, workspaceInAddress } from '../src/lib/session/address';
import { A } from './support/backend';

test('the address names the workspace', () => {
    expect(workspaceInAddress('/w/one/leads/two')).toBe('one');
    expect(workspaceInAddress('/w/one')).toBe('one');
    for (const other of ['/', '/w', '/w/', '/x/w/one']) expect(workspaceInAddress(other)).toBeNull();
    expect(isWorkspaceId(A)).toBe(true);
    for (const other of ['one', A.slice(1), `${A}0`, `${A}\n`, `{${A}}`]) expect(isWorkspaceId(other)).toBe(false);
});

test.each([
    `/w/${A}`,
    `/w/${A}/leads`,
    `/w/${A}/leads/new`,
    `/w/${A}/leads?view=table&stage=pitched&due=true&sort=brand&direction=asc`,
])('%s is a page to return to', (page) => {
    expect(safeReturnPath(page)).toBe(page);
    expect(entrySearch.parse({ return: page })).toEqual({ return: page });
});

const LEADS = `/w/${A}/leads`;
test('what someone searched for is not kept for the next person', () => {
    expect(safeReturnPath(`${LEADS}?q=Aster%20Ames&stage=pitched&other=x&due=true`)).toBe(
        `${LEADS}?stage=pitched&due=true`,
    );
    expect(safeReturnPath(`${LEADS}?q=Aster`)).toBe(LEADS);
    expect(safeReturnPath(`${LEADS}#Aster`)).toBe(LEADS);
});

test.each([
    // Other origins, in every form that a browser takes for one.
    'https://evil.example',
    `https://evil.example${LEADS}`,
    '//evil.example',
    `//evil.example${LEADS}`,
    `///evil.example${LEADS}`,
    `/\\evil.example${LEADS}`,
    `\\\\evil.example${LEADS}`,
    `/\t/evil.example${LEADS}`,
    `\n//evil.example${LEADS}`,
    ` //evil.example${LEADS}`,
    `https:evil.example${LEADS}`,
    `http:/evil.example${LEADS}`,
    `https://this-app.invalid${LEADS}`,
    // Encoded forms.
    '%2F%2Fevil.example',
    '/%2Fevil.example',
    '/%5Cevil.example',
    encodeURIComponent(LEADS),
    // Not an address of a page.
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'java\nscript:alert(1)',
    `javascript:alert(1)//w/${A}`,
    `data:text/html,/w/${A}`,
    // The start page itself, and paths that leave the workspace.
    '',
    '/',
    '/?return=%2F',
    '/login',
    '/api/app/logout',
    `/w/${A}/../..`,
    `/w/${A}/../../login`,
    `/w/${A}/%2e%2e/%2e%2e/login`,
    `/w/${A}/..\\..\\login`,
    '/w/..//evil.example',
    '/w/not-a-workspace/leads',
    `/w/${A}x/leads`,
])('%j is no page to return to', (page) => {
    expect(safeReturnPath(page)).toBeNull();
    expect(entrySearch.parse({ return: page })).toEqual({});
});

test('a wrong search of the start page is dropped', () => {
    expect(entrySearch.parse({ return: ['/w/x'], ended: 'hacked' })).toEqual({});
    expect(entrySearch.parse({ ended: 'session_ended' })).toEqual({ ended: 'session_ended' });
});

test('only a session that ended by itself remembers the page', () => {
    const page = { pathname: LEADS, search: '?q=a%26b&stage=pitched' };
    const address = new URL(addressAfterEnd('session_ended', page), 'https://app.example.test');
    expect(address.pathname).toBe('/');
    expect(Object.fromEntries(address.searchParams)).toEqual({
        ended: 'session_ended',
        return: `${LEADS}?stage=pitched`,
    });
    for (const reason of ['signed_out', 'account_suspended', 'user_changed'] as const)
        expect(addressAfterEnd(reason, page)).toBe(`/?ended=${reason}`);
    expect(addressAfterEnd('session_ended', { pathname: '/', search: '' })).toBe('/?ended=session_ended');
});
