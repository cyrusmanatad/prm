import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { cn } from '@weavdash/ui/cn';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Textarea } from '@weavdash/ui/textarea';
import { ChevronRight, Plus, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { CURRENCIES } from '../leads/model';
import { count } from '../shared/format';
import { ScaledKit } from './frame';
import { kitOf, nextKey, TEMPLATES, type KitForm, type KitWords } from './model';
import type { KitImage, SectionKey, Template } from './types';
import { fieldId, type KitFormState } from './use-kit-form';

type Sections = KitForm['sections'];

/** The form of the page. Its parts stand in the order in which the chosen look shows them. */
export function KitFields({
    state,
    words,
    images,
    pictures,
}: {
    state: KitFormState;
    words: KitWords;
    images: KitImage[];
    /** Pictures are kept apart from the form, so their part comes from outside. */
    pictures: ReactNode;
}) {
    const { form, errors, change } = state;
    const { audience, rates, partners } = form.sections;
    const setSection = <Key extends SectionKey>(key: Key, next: Partial<Sections[Key]>, clears?: string[]) =>
        change((now) => ({ ...now, sections: { ...now.sections, [key]: { ...now.sections[key], ...next } } }), clears);
    const has = (prefix: string) => Object.keys(errors).some((key) => key.startsWith(`${prefix}.`));

    const parts: Record<SectionKey, ReactNode> = {
        audience: (
            <Part
                key="audience"
                title={words.sections.audience}
                note={count(audience.rows.length, 'platform')}
                shown={audience.visible}
                onShown={(visible) => setSection('audience', { visible })}
                wrong={has('audience')}
            >
                <p className="mb-4 text-sm text-foreground-muted">You type these in. WeavDash does not check them.</p>
                <Rows
                    rows={audience.rows}
                    limit={8}
                    add="Add a platform"
                    name={(row, at) => row.platform || `platform ${at}`}
                    first={(key) => `audience.${key}.platform`}
                    fresh={() => ({ key: nextKey(), platform: '', followers: '', avg_views: '', engagement: '' })}
                    onRows={(rows) => setSection('audience', { rows })}
                >
                    {(row, set) => {
                        const field = (name: 'followers' | 'avg_views' | 'engagement', label: string) => (
                            <Field
                                id={fieldId(`audience.${row.key}.${name}`)}
                                label={label}
                                error={errors[`audience.${row.key}.${name}`]}
                            >
                                <Input
                                    inputMode="decimal"
                                    autoComplete="off"
                                    value={row[name]}
                                    onChange={(event) =>
                                        set({ [name]: event.target.value }, [`audience.${row.key}.${name}`])
                                    }
                                />
                            </Field>
                        );
                        return (
                            <div className="grid grid-cols-2 gap-3 @md:grid-cols-3">
                                <Field
                                    id={fieldId(`audience.${row.key}.platform`)}
                                    label="Platform"
                                    required
                                    error={errors[`audience.${row.key}.platform`]}
                                    className="col-span-full"
                                >
                                    <Input
                                        maxLength={60}
                                        value={row.platform}
                                        onChange={(event) =>
                                            set({ platform: event.target.value }, [`audience.${row.key}.platform`])
                                        }
                                    />
                                </Field>
                                {field('followers', 'Followers')}
                                {field('avg_views', 'Average views')}
                                {field('engagement', 'Engagement, %')}
                            </div>
                        );
                    }}
                </Rows>
                <Field id={fieldId('audience.note')} label="Note" error={errors['audience.note']} className="mt-5">
                    <Textarea
                        rows={2}
                        value={audience.note}
                        onChange={(event) => setSection('audience', { note: event.target.value }, ['audience.note'])}
                    />
                </Field>
            </Part>
        ),
        portfolio: (
            <Part
                key="portfolio"
                title={words.sections.portfolio}
                note={count(images.length, 'picture')}
                shown={form.sections.portfolio.visible}
                onShown={(visible) => setSection('portfolio', { visible })}
            >
                {pictures}
            </Part>
        ),
        rates: (
            <Part
                key="rates"
                title={words.sections.rates}
                note={rates.mode === 'on_request' ? 'On request' : count(rates.packages.length, 'package')}
                shown={rates.visible}
                onShown={(visible) => setSection('rates', { visible })}
                wrong={has('rates')}
            >
                <div className="mb-5 grid gap-4 @md:grid-cols-2">
                    <Field label="What to show">
                        <Select
                            value={rates.mode}
                            onValueChange={(mode) => setSection('rates', { mode: mode as Sections['rates']['mode'] })}
                        >
                            <SelectItem value="packages">Packages</SelectItem>
                            <SelectItem value="on_request">That they are on request</SelectItem>
                        </Select>
                    </Field>
                    {rates.mode === 'packages' && (
                        <Field label="Currency">
                            <Select
                                value={rates.currency}
                                onValueChange={(currency) => setSection('rates', { currency })}
                            >
                                {CURRENCIES.map((value) => (
                                    <SelectItem key={value} value={value}>
                                        {value}
                                    </SelectItem>
                                ))}
                            </Select>
                        </Field>
                    )}
                </div>
                {rates.mode === 'packages' && (
                    <Rows
                        rows={rates.packages}
                        limit={6}
                        add="Add a package"
                        name={(row, at) => row.name || `package ${at}`}
                        first={(key) => `rates.${key}.name`}
                        fresh={() => ({ key: nextKey(), name: '', price: '', details: '' })}
                        onRows={(packages) => setSection('rates', { packages })}
                    >
                        {(row, set) => (
                            <div className="grid gap-3 @md:grid-cols-[minmax(0,1fr)_8rem]">
                                <Field
                                    id={fieldId(`rates.${row.key}.name`)}
                                    label="Name"
                                    required
                                    error={errors[`rates.${row.key}.name`]}
                                >
                                    <Input
                                        maxLength={80}
                                        value={row.name}
                                        onChange={(event) =>
                                            set({ name: event.target.value }, [`rates.${row.key}.name`])
                                        }
                                    />
                                </Field>
                                <Field
                                    id={fieldId(`rates.${row.key}.price`)}
                                    label="Price"
                                    error={errors[`rates.${row.key}.price`]}
                                >
                                    <Input
                                        inputMode="decimal"
                                        autoComplete="off"
                                        placeholder="On request"
                                        value={row.price}
                                        onChange={(event) =>
                                            set({ price: event.target.value }, [`rates.${row.key}.price`])
                                        }
                                    />
                                </Field>
                                <Field
                                    id={fieldId(`rates.${row.key}.details`)}
                                    label="What is in it"
                                    error={errors[`rates.${row.key}.details`]}
                                    className="col-span-full"
                                >
                                    <Textarea
                                        rows={2}
                                        value={row.details}
                                        onChange={(event) =>
                                            set({ details: event.target.value }, [`rates.${row.key}.details`])
                                        }
                                    />
                                </Field>
                            </div>
                        )}
                    </Rows>
                )}
            </Part>
        ),
        partners: (
            <Part
                key="partners"
                title={words.sections.partners}
                note={count(partners.items.length, 'name')}
                shown={partners.visible}
                onShown={(visible) => setSection('partners', { visible })}
                wrong={has('partners')}
            >
                <p className="mb-4 text-sm text-foreground-muted">
                    Ask before you name someone. This list has nothing to do with your {words.lead}s.
                </p>
                <Rows
                    rows={partners.items}
                    limit={24}
                    add="Add a name"
                    name={(row, at) => row.name || `name ${at}`}
                    first={(key) => `partners.${key}.name`}
                    fresh={() => ({ key: nextKey(), name: '', url: '' })}
                    onRows={(items) => setSection('partners', { items })}
                >
                    {(row, set) => (
                        <Pair
                            fields={[
                                {
                                    id: `partners.${row.key}.name`,
                                    label: 'Name',
                                    value: row.name,
                                    key: 'name',
                                    required: true,
                                },
                                { id: `partners.${row.key}.url`, label: 'Website', value: row.url, key: 'url' },
                            ]}
                            errors={errors}
                            onChange={set}
                        />
                    )}
                </Rows>
            </Part>
        ),
    };

    return (
        <div className="@container flex flex-col gap-3">
            <LookChoice
                form={form}
                images={images}
                words={words}
                onChange={(template) => change((now) => ({ ...now, template }))}
            />
            <section aria-labelledby="kit-about" className="rounded-lg border border-border bg-surface p-5">
                <h2 id="kit-about" className="mb-4 text-base">
                    About you
                </h2>
                <div className="flex flex-col gap-4">
                    <Field id={fieldId('title')} label="Title" required error={errors.title}>
                        <Input
                            value={form.title}
                            onChange={(event) => change((now) => ({ ...now, title: event.target.value }), ['title'])}
                        />
                    </Field>
                    <Field
                        id={fieldId('bio')}
                        label="Introduction"
                        hint="The first paragraph stands out. Leave an empty line before the next."
                        error={errors.bio}
                    >
                        <Textarea
                            rows={7}
                            value={form.bio}
                            onChange={(event) => change((now) => ({ ...now, bio: event.target.value }), ['bio'])}
                        />
                    </Field>
                    <Field id={fieldId('website')} label="Website" error={errors.website}>
                        <Input
                            type="url"
                            inputMode="url"
                            value={form.website}
                            onChange={(event) =>
                                change((now) => ({ ...now, website: event.target.value }), ['website'])
                            }
                        />
                    </Field>
                    <CheckboxField
                        label="Let visitors write to you"
                        hint={`Adds a button and a contact form. What arrives becomes a ${words.lead} at once. Your email address stays private. The form pauses after 20 enquiries in 24 hours.`}
                    >
                        <Checkbox
                            checked={form.enquiries}
                            onCheckedChange={(on) => change((now) => ({ ...now, enquiries: on === true }))}
                        />
                    </CheckboxField>
                </div>
            </section>
            {TEMPLATES[form.template].order.map((key) => parts[key])}
            <Part title="Elsewhere" note={count(form.social_links.length, 'account')} wrong={has('social')}>
                <p className="mb-4 text-sm text-foreground-muted">Plain links. WeavDash does not connect to them.</p>
                <Rows
                    rows={form.social_links}
                    limit={8}
                    add="Add an account"
                    name={(row, at) => row.label || `account ${at}`}
                    first={(key) => `social.${key}.label`}
                    fresh={() => ({ key: nextKey(), label: '', url: '' })}
                    onRows={(social_links) => change((now) => ({ ...now, social_links }))}
                >
                    {(row, set) => (
                        <Pair
                            fields={[
                                {
                                    id: `social.${row.key}.label`,
                                    label: 'Name',
                                    value: row.label,
                                    key: 'label',
                                    required: true,
                                },
                                {
                                    id: `social.${row.key}.url`,
                                    label: 'Address',
                                    value: row.url,
                                    key: 'url',
                                    required: true,
                                },
                            ]}
                            errors={errors}
                            onChange={set}
                        />
                    )}
                </Rows>
            </Part>
        </div>
    );
}

/** The three looks, each drawn with what the page holds now. */
export function LookChoice({
    form,
    images,
    words,
    onChange,
}: {
    form: KitForm;
    images: KitImage[];
    words: KitWords;
    onChange: (template: Template) => void;
}) {
    const name = useId();
    return (
        <fieldset className="rounded-lg border border-border bg-surface p-5">
            <legend className="float-left mb-3 w-full font-display text-base font-bold">Look</legend>
            <div className="clear-both grid grid-cols-3 gap-3">
                {(Object.keys(TEMPLATES) as Template[]).map((template) => (
                    <label
                        key={template}
                        className="group min-w-0 cursor-pointer rounded-md has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-primary"
                    >
                        <input
                            type="radio"
                            name={name}
                            value={template}
                            checked={form.template === template}
                            onChange={() => onChange(template)}
                            className="sr-only"
                            aria-describedby={`${name}-text`}
                        />
                        <span
                            aria-hidden="true"
                            inert
                            className="block overflow-hidden rounded-md border-2 border-border transition-colors group-has-checked:border-primary forced-colors:group-has-checked:border-[Highlight]"
                        >
                            <ScaledKit
                                kit={{ ...kitOf(form), template }}
                                images={images}
                                words={words}
                                width={860}
                                height="7.5rem"
                            />
                        </span>
                        <span className="mt-1.5 block text-center text-sm font-medium group-has-checked:font-semibold group-has-checked:text-primary forced-colors:group-has-checked:underline">
                            {TEMPLATES[template].name}
                        </span>
                    </label>
                ))}
            </div>
            <p id={`${name}-text`} className="mt-3 text-sm text-foreground-muted">
                {TEMPLATES[form.template].text} What you wrote stays when you change the look.
            </p>
        </fieldset>
    );
}

/** A part of the form that can be folded, with the choice to show it on the page. */
function Part({
    title,
    note,
    shown,
    onShown,
    wrong = false,
    children,
}: {
    title: string;
    note: string;
    shown?: boolean;
    onShown?: (shown: boolean) => void;
    /** Something in it must be corrected, so it opens. */
    wrong?: boolean;
    children: ReactNode;
}) {
    const id = useId();
    const [opened, setOpened] = useState(false);
    const open = opened || wrong;
    return (
        <section aria-labelledby={id} className="rounded-lg border border-border bg-surface">
            <div className="flex items-center gap-2 pr-3">
                <h2 id={id} className="min-w-0 flex-1 text-base">
                    <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpened(!open)}
                        className="flex min-h-14 w-full items-center gap-2 rounded-lg pl-4 text-left"
                    >
                        <ChevronRight
                            aria-hidden="true"
                            className={cn('size-4 shrink-0 transition-transform', open && 'rotate-90')}
                        />
                        <span className="min-w-0 wrap-anywhere">{title}</span>
                        <span className="font-sans text-sm font-normal text-foreground-muted">{note}</span>
                    </button>
                </h2>
                {onShown && (
                    <label className="flex cursor-pointer items-center text-sm">
                        <Checkbox
                            aria-label={`Show ${title} on the page`}
                            checked={shown}
                            onCheckedChange={(on) => onShown(on === true)}
                        />
                        <span aria-hidden="true" className="pr-2">
                            Show
                        </span>
                    </label>
                )}
            </div>
            {open && <div className="@container border-t border-border-subtle p-5">{children}</div>}
        </section>
    );
}

/** Rows that can be added and removed. The focus goes to the new row, or to what is left. */
function Rows<Row extends { key: number }>({
    rows,
    limit,
    add,
    name,
    first,
    fresh,
    onRows,
    children,
}: {
    rows: Row[];
    limit: number;
    add: string;
    name: (row: Row, at: number) => string;
    /** The key of the first field of a row. */
    first: (key: number) => string;
    fresh: () => Row;
    onRows: (rows: Row[], clears?: string[]) => void;
    children: (row: Row, set: (next: Partial<Row>, clears?: string[]) => void) => ReactNode;
}) {
    const id = useId();
    return (
        <>
            {rows.length > 0 && (
                <ul className="mb-3 flex flex-col">
                    {rows.map((row, index) => (
                        <li
                            key={row.key}
                            className="flex items-start gap-1 border-t border-border-subtle py-4 first:border-t-0 first:pt-0"
                        >
                            <div role="group" aria-label={name(row, index + 1)} className="min-w-0 flex-1">
                                {children(row, (next, clears) =>
                                    onRows(
                                        rows.map((other) => (other.key === row.key ? { ...other, ...next } : other)),
                                        clears,
                                    ),
                                )}
                            </div>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Remove ${name(row, index + 1)}`}
                                className="mt-6"
                                onClick={() => {
                                    flushSync(() => onRows(rows.filter(({ key }) => key !== row.key)));
                                    const next = rows[index + 1] ?? rows[index - 1];
                                    document.getElementById(next ? fieldId(first(next.key)) : id)?.focus();
                                }}
                            >
                                <X aria-hidden="true" />
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
            {rows.length < limit ? (
                <Button
                    id={id}
                    variant="ghost"
                    className="-ml-4"
                    onClick={() => {
                        const row = fresh();
                        flushSync(() => onRows([...rows, row]));
                        document.getElementById(fieldId(first(row.key)))?.focus();
                    }}
                >
                    <Plus aria-hidden="true" />
                    {add}
                </Button>
            ) : (
                <p className="text-sm text-foreground-muted">There is room for {limit}.</p>
            )}
        </>
    );
}

/** Two short fields beside each other. */
function Pair<Key extends string>({
    fields,
    errors,
    onChange,
}: {
    fields: { id: string; label: string; value: string; key: Key; required?: boolean }[];
    errors: Record<string, string>;
    onChange: (next: Record<Key, string>, clears: string[]) => void;
}) {
    return (
        <div className="grid gap-3 @md:grid-cols-2">
            {fields.map(({ id, label, value, key, required }) => (
                <Field key={id} id={fieldId(id)} label={label} required={required} error={errors[id]}>
                    <Input
                        autoComplete="off"
                        inputMode={key === 'url' ? 'url' : undefined}
                        value={value}
                        onChange={(event) => onChange({ [key]: event.target.value } as Record<Key, string>, [id])}
                    />
                </Field>
            ))}
        </div>
    );
}
