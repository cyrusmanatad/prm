import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Checkbox } from '@weavdash/ui/checkbox';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Select } from '@weavdash/ui/select';
import { Textarea } from '@weavdash/ui/textarea';

const attribute = (tag: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
const tag = (html: string, pattern: RegExp) => pattern.exec(html)?.[0] ?? '';

test.each([
    ['input', <Input key="1" />],
    ['textarea', <Textarea key="2" />],
    ['button', <Select key="3" />],
])('a field links its label, hint and error to its %s', (name, control) => {
    const html = renderToStaticMarkup(
        <Field id="email" label="Email" hint="For the pitch." error="Add an ending." required>
            {control}
        </Field>,
    );
    const element = tag(html, new RegExp(`<${name}[^>]*>`));
    expect(attribute(element, 'id')).toBe('email');
    expect(attribute(element, 'aria-describedby')).toBe('email-error email-hint');
    expect(attribute(element, 'aria-invalid')).toBe('true');
    expect(attribute(element, 'aria-required')).toBe('true');
    expect(attribute(tag(html, /<label[^>]*>/), 'for')).toBe('email');
});

test('a field without an error keeps an empty live region and describes nothing', () => {
    const html = renderToStaticMarkup(
        <Field label="Email">
            <Input />
        </Field>,
    );
    expect(html).toMatch(/<div id="[^"]+-error" aria-live="polite"><\/div>/);
    expect(html).not.toMatch(/ aria-(?:describedby|invalid|required)="/);
});

test('two fields have different ids', () => {
    const html = renderToStaticMarkup(
        <>
            <Field label="Brand">
                <Input />
            </Field>
            <CheckboxField label="Remind me">
                <Checkbox />
            </CheckboxField>
        </>,
    );
    const ids = [...html.matchAll(/ for="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(html).toContain(` id="${id}"`);
});
