import { expect, test } from 'vitest';
import { router } from '../src/app/router';

test.skip('the route table holds only the placeholder', () => {
    expect(Object.keys(router.routesByPath)).toEqual(['/']);
});
