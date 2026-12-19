import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Button } from '@weavdash/ui/button';
import { TextLink } from '@weavdash/ui/link';

test('does not submit a form unless asked to', () => {
    expect(renderToStaticMarkup(<Button>Save</Button>)).toMatch(/^<button type="button" class="[^"]+">Save<\/button>$/);
    expect(renderToStaticMarkup(<Button type="submit">Save</Button>)).toContain('<button type="submit"');
});

test('passes native attributes through', () => {
    expect(renderToStaticMarkup(<Button disabled aria-label="Close" />)).toContain('disabled="" aria-label="Close"');
});

test('a class from outside wins over its own', () => {
    const html = renderToStaticMarkup(<Button className="min-h-11 w-full">Save</Button>);
    expect(html).toContain('min-h-11 w-full');
    expect(html).not.toContain('min-h-control');
});

test('gives its look to a link without making it a button', () => {
    const html = renderToStaticMarkup(
        <Button asChild>
            <a href="/leads">Leads</a>
        </Button>,
    );
    expect(html).toMatch(/^<a href="\/leads" class="[^"]*bg-primary[^"]*">Leads<\/a>$/);
});

test('a text link gives its look to the link of a router', () => {
    const html = renderToStaticMarkup(
        <TextLink asChild className="text-sm">
            <a href="/leads">All leads</a>
        </TextLink>,
    );
    expect(html).toMatch(/^<a href="\/leads" class="[^"]*underline[^"]*text-sm">All leads<\/a>$/);
});

test('an icon button must have a name', () => {
    // @ts-expect-error -- neither aria-label nor aria-labelledby
    const unnamed = <Button size="icon" />;
    const named = [
        <Button key="1" size="icon" aria-label="Close" />,
        <Button key="2" size="icon" aria-labelledby="id" />,
    ];
    expect([unnamed, ...named]).toHaveLength(3);
});

test('says that work is running and stays focusable', () => {
    const html = renderToStaticMarkup(<Button pending>Save</Button>);
    expect(html).toContain('aria-busy="true" aria-disabled="true"');
    expect(html).not.toContain('disabled=""');
});
