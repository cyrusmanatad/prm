import { expect, test } from 'vitest';
import { router } from '../src/app/router';

test('the route table holds the start page, the component page, the application and the pages of people outside', () => {
    expect(Object.keys(router.routesByPath).sort()).toEqual([
        '/',
        '/$experience',
        '/$experience/$area',
        '/$experience/$area/$record',
        '/client/$experience/$request',
        '/components',
        '/kit/$experience',
        '/kit/$experience/contact',
        '/lead-link/$experience/$link',
    ]);
});
