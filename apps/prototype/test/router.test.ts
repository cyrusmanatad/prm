import { expect, test } from 'vitest';
import { router } from '../src/app/router';

test('the route table holds the start page and the component page', () => {
    expect(Object.keys(router.routesByPath).sort()).toEqual(['/', '/components']);
});
