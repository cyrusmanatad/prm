import { expect, test } from 'vitest';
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
