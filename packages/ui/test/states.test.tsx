import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Notice } from '@weavdash/ui/notice';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import { TableHead } from '@weavdash/ui/table';

test('a failure and a conflict interrupt, a standing condition does not', () => {
    const alerts = (['error', 'conflict', 'done', 'paused', 'read-only'] as const).map((kind) =>
        renderToStaticMarkup(<Notice kind={kind} title="Title" />).includes('role="alert"'),
    );
    expect(alerts).toEqual([true, true, false, false, false]);
});

test('the buttons of a notice are not part of the alert', () => {
    const html = renderToStaticMarkup(<Notice kind="conflict" title="Title" actions={<button>Review</button>} />);
    expect(html).toMatch(/Title<\/p><\/div><\/div><div[^>]*><button>Review/);
});

test('a page state has a heading of the level asked for', () => {
    expect(renderToStaticMarkup(<PageState kind="empty" title="No leads yet" />)).toContain('<h2');
    expect(renderToStaticMarkup(<PageState kind="error" heading="h1" title="No access" />)).toContain('<h1');
});

test('loading rows bring a status region, which starts empty, and hide their shapes', () => {
    const html = renderToStaticMarkup(<LoadingRows label="Loading leads" rows={2} />);
    expect(html).toMatch(/<span role="status" class="sr-only"><\/span>/);
    expect(html.match(/<span aria-hidden="true"/g)).toHaveLength(6);
});

test('only a failure to load interrupts', () => {
    const alerts = (['empty', 'error', 'paused'] as const).map((kind) =>
        renderToStaticMarkup(<PageState kind={kind} title="Title" />).includes('role="alert"'),
    );
    expect(alerts).toEqual([false, true, false]);
});

test('the title of a row differs from the title of a column', () => {
    expect(renderToStaticMarkup(<TableHead>Due</TableHead>)).toContain('scope="col"');
    expect(renderToStaticMarkup(<TableHead scope="row">Fern</TableHead>)).not.toContain('text-xs');
});
