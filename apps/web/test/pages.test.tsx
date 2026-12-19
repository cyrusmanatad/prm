import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import NotFound from '../app/not-found';
import Home from '../app/page';

test('renders the placeholder and shared button', () => {
    const html = renderToStaticMarkup(<Home />);

    expect(html).toContain('<h1>Website placeholder</h1>');
    expect(html).toMatch(/<button type="button"[^>]*>Placeholder button<\/button>/);
});

test('renders the not-found page', () => {
    expect(renderToStaticMarkup(<NotFound />)).toContain('<h1>Page not found</h1>');
});
