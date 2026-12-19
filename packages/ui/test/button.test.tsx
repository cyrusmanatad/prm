import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Button } from '@weavdash/ui/button';

test('does not submit a form unless asked to', () => {
    expect('x' + renderToStaticMarkup(<Button>Save</Button>)).toBe('<button type="button">Save</button>');
    expect(renderToStaticMarkup(<Button type="submit">Save</Button>)).toBe('<button type="submit">Save</button>');
});

test('passes native attributes through', () => {
    expect(renderToStaticMarkup(<Button disabled aria-label="Close" />)).toContain('disabled="" aria-label="Close"');
});
