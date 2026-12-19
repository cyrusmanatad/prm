import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Stage, stages } from '@weavdash/ui/stage';

const sewn = (html: string) => html.match(/stroke-current/g)?.length ?? 0;

test('each stage has its name and one more stitch than the one before', () => {
    const marks = stages.map(({ value, label }) => {
        const html = renderToStaticMarkup(<Stage stage={value} />);
        expect(html).toContain(label);
        return [label, sewn(html)];
    });
    expect(marks).toEqual([
        ['Lead', 1],
        ['Pitched', 2],
        ['Negotiating', 3],
        ['Onboarded', 4],
        ['Active', 5],
        ['Repeat Client', 5],
        ['Lost', 0],
    ]);
});

test('the marks of all stages differ without their colour', () => {
    const shapes = stages.map(({ value }) =>
        renderToStaticMarkup(<Stage stage={value} />)
            .replace(/\b(?:text-stage|stroke)-[\w-]+/g, '')
            .replace(/<\/svg>.*/, ''),
    );
    expect(new Set(shapes).size).toBe(stages.length);
});
