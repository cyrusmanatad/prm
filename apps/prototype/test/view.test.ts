import { expect, test } from 'vitest';
import { parseSearch, viewHref, viewOf } from '../src/app/view';

test('an address without choices is the default view', () => {
    expect(viewOf(parseSearch({}))).toEqual({
        role: 'owner',
        data: 'normal',
        state: 'normal',
        accent: 'purple',
        nav: 'sidebar',
        home: 'queue',
        save: 'works',
        plan: 'room',
        record: 'tabs',
        form: 'page',
    });
});

test('unknown and default values leave the address', () => {
    expect(parseSearch({ role: 'owner', nav: 'rail', data: 'huge', other: 1 })).toEqual({ nav: 'rail' });
    expect(viewHref('/partner/home', { role: 'owner', nav: 'sidebar' })).toBe('/partner/home');
});

test('a link keeps every choice, and reading it gives the same view', () => {
    const search = { role: 'viewer', nav: 'rail', home: 'balanced', workspace: 'slow-table' } as const;
    const href = viewHref('/partner/leads', search);
    const { pathname, searchParams } = new URL(href, 'http://localhost');
    expect(pathname).toBe('/partner/leads');
    expect(parseSearch(Object.fromEntries(searchParams))).toEqual(search);
});
