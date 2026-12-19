import { expect, test } from 'vitest';
import { router } from '../src/app/router';

test('the route table holds the start page, the component page and the application', () => {
    expect(Object.keys(router.routesByPath).sort()).toEqual([
        '/',
        '/$experience',
        '/$experience/$area',
        '/$experience/$area/$record',
        '/components',
    ]);
});
