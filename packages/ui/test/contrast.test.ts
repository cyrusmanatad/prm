import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = readFileSync(new URL('../src/tokens.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of every block whose selector list contains `selector` and nothing that depends on a device. */
function declarations(selector: string): Map<string, string> {
    const blocks = [...css.replace(/@media[^{]*\{[\s\S]*?\}\s*\}/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    const found = blocks.filter(([, names = '']) => names.split(',').some((name) => name.trim() === selector));
    expect(found.length, selector).toBeGreaterThan(0);
    return new Map(
        found.flatMap(([, , body = '']) =>
            [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name = '', value = '']) => [name, value] as const),
        ),
    );
}

const brand = declarations(':root');
const accents = {
    purple: new Map([...brand, ...declarations("[data-appearance='purple']")]),
    burgundy: new Map([...brand, ...declarations("[data-appearance='burgundy']")]),
};
const roles = new Map(
    [...css.matchAll(/--color-([\w-]+): var\((--wd-[\w-]+)\);/g)].map(([, a = '', b = '']) => [a, b]),
);

function luminance(accent: Map<string, string>, role: string): number {
    const value = accent.get(roles.get(role) ?? '') ?? '';
    const hex = value.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
    expect(hex, role).toMatch(/^#[0-9a-f]{6}$/);
    const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
        const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(accent: Map<string, string>, first: string, second: string): number {
    const [dark = 0, light = 0] = [luminance(accent, first), luminance(accent, second)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
}

/** Text, and the surfaces it is used on. WCAG 2.2, 1.4.3: 4.5 to 1. */
const TEXT = {
    foreground: ['background', 'surface', 'sunken', 'primary-soft', 'primary-wash'],
    'foreground-soft': ['background', 'surface', 'sunken', 'primary-wash'],
    'foreground-muted': ['background', 'surface', 'sunken'],
    primary: ['background', 'surface', 'primary-soft', 'primary-wash'],
    'primary-foreground': ['primary', 'primary-hover'],
    'danger-foreground': ['danger', 'danger-hover'],
    success: ['background', 'surface', 'success-soft'],
    warning: ['background', 'surface', 'warning-soft'],
    danger: ['background', 'surface', 'danger-soft'],
    background: ['foreground'],
};

/** Edges and marks that are needed to find a control or its state. WCAG 2.2, 1.4.11: 3 to 1. */
const CONTROLS = {
    'border-field': ['background', 'surface'],
    'danger-border': ['background', 'surface'],
    ring: ['background', 'surface', 'sunken', 'primary-soft', 'primary-wash'],
    primary: ['background', 'surface'],
    danger: ['background', 'surface'],
};

const pairs = (list: Record<string, string[]>) =>
    Object.entries(list).flatMap(([front, backs]) => backs.map((back) => [front, back] as const));

describe.each(Object.entries(accents))('%s', (_name, accent) => {
    test.each(pairs(TEXT))('text %s on %s', (front, back) => {
        expect(contrast(accent, front, back)).toBeGreaterThanOrEqual(4.5);
    });

    test.each(pairs(CONTROLS))('control %s on %s', (front, back) => {
        expect(contrast(accent, front, back)).toBeGreaterThanOrEqual(3);
    });
});

test('the accents differ only in the accent', () => {
    const changed = [...accents.purple].filter(([name, value]) => accents.burgundy.get(name) !== value);
    expect(changed.map(([name]) => name)).toEqual([
        '--wd-brand',
        '--wd-brand-hover',
        '--wd-brand-soft',
        '--wd-brand-wash',
    ]);
});
