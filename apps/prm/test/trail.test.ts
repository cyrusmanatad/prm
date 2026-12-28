import { createMemoryHistory } from '@tanstack/react-router';
import { expect, test } from 'vitest';
import { cameBackFrom, followTrail, visitBefore } from '../src/lib/trail';

test('the nearest visit before this page, never one that lies ahead', () => {
    const history = createMemoryHistory({ initialEntries: ['/leads?q=a'] });
    followTrail(history);
    expect(visitBefore('/leads')).toBeNull();
    history.replace('/leads?q=aster');
    history.push('/leads/1');
    expect(visitBefore('/leads')).toEqual({ search: 'q=aster', steps: 1 });
    expect(cameBackFrom()).toBeNull();
    history.push('/leads?q=b');
    history.back();
    // The list ahead was opened later.
    expect(visitBefore('/leads')).toEqual({ search: 'q=aster', steps: 1 });
    // Its place in the history is taken by another page.
    history.push('/leads/2');
    expect(visitBefore('/leads')).toEqual({ search: 'q=aster', steps: 2 });
    history.go(-2);
    expect(cameBackFrom()).toBe('/leads/2');
    history.forward();
    expect(cameBackFrom()).toBeNull();
});
