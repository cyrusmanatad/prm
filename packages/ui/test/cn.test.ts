import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { cn } from '@weavdash/ui/cn';

const css = readFileSync(new URL('../src/tokens.css', import.meta.url), 'utf8');
/** The names that tokens.css defines in one of Tailwind's scales. */
const names = (scale: string) =>
    [...css.matchAll(new RegExp(`^ {4}--${scale}-([a-z0-9]+(?:-[a-z0-9]+)*):`, 'gm'))].map(([, name = '']) => name);

/** Scale, the start of its class, and a class of the same property that must replace it. */
const SCALES = [
    ['color', 'bg', 'bg-transparent'],
    ['color', 'border', 'border-transparent'],
    ['font', 'font', 'font-mono'],
    ['text', 'text', 'text-[1px]'],
    ['font-weight', 'font', 'font-[1]'],
    ['spacing', 'h', 'h-1'],
    ['spacing', 'min-h', 'min-h-1'],
    ['spacing', 'size', 'size-1'],
    ['radius', 'rounded', 'rounded-none'],
    ['shadow', 'shadow', 'shadow-none'],
    ['animate', 'animate', 'animate-none'],
] as const;

test.each(SCALES)('the later of two %s classes wins (%s-*)', (scale, start, other) => {
    const found = names(scale).filter((name) => scale !== 'font' || !name.startsWith('weight'));
    expect(found.length).toBeGreaterThan(0);
    for (const name of found) {
        const own = `${start}-${name}`;
        expect(cn(own, other)).toBe(other);
        expect(cn(other, own)).toBe(own);
    }
});

test('a size and a colour of text are kept together', () => {
    expect(cn('text-sm', 'text-primary')).toBe('text-sm text-primary');
});
