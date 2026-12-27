import { expect, test } from 'vitest';
import { workspaceInAddress } from '../src/app/address';
import { router } from '../src/app/router';

test('the route table', () => {
    expect(Object.keys(router.routesByPath).sort()).toEqual([
        '/',
        '/w/$workspaceId',
        '/w/$workspaceId/leads',
        '/w/$workspaceId/leads/$leadId',
        '/w/$workspaceId/leads/new',
    ]);
});

test('the address names the workspace', () => {
    expect(workspaceInAddress('/w/one/leads/two')).toBe('one');
    expect(workspaceInAddress('/w/one')).toBe('one');
    for (const other of ['/', '/w', '/w/', '/x/w/one']) expect(workspaceInAddress(other)).toBeNull();
});
