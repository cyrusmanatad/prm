import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Input } from '@weavdash/ui/input';
import { Stage, stages } from '@weavdash/ui/stage';
import { Archive, Check, CircleAlert, Clock, Send, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Example, Group, Section } from './section';

const BUTTONS = [
    { variant: 'primary', title: 'Primary', note: 'One in a view.', label: 'Send', Icon: Send },
    { variant: 'secondary', title: 'Secondary', note: 'Any other action.', label: 'Snooze', Icon: Clock },
    { variant: 'ghost', title: 'Ghost', note: 'Minor or repeated actions.', label: 'Archive', Icon: Archive },
    { variant: 'danger', title: 'Danger', note: 'Asks for confirmation first.', label: 'Delete', Icon: Trash2 },
] as const;

const SHOWN = [
    { name: 'Hover', show: 'hover' },
    { name: 'Pressed', show: 'pressed' },
    { name: 'Focus', show: 'focus' },
] as const;

export function Buttons() {
    return (
        <Section
            id="buttons"
            title="Buttons"
            text="Weight follows importance. On a touch screen every button is at least 44 pixels high, with a mouse 36."
        >
            {BUTTONS.map(({ variant, title, note, label, Icon }) => (
                <Group key={variant} title={title} note={note}>
                    <div className="flex flex-wrap gap-x-4 gap-y-5">
                        <Example name="Default">
                            <Button variant={variant}>{label}</Button>
                        </Example>
                        {/* Pictures of a state. The default button beside them is the one to reach by keyboard. */}
                        {SHOWN.map(({ name, show }) => (
                            <Example key={show} name={name}>
                                <Button variant={variant} data-show={show} tabIndex={-1}>
                                    {label}
                                </Button>
                            </Example>
                        ))}
                        <Example name="Working">
                            <Button variant={variant} pending tabIndex={-1}>
                                {label}
                            </Button>
                        </Example>
                        <Example name="Disabled">
                            <Button variant={variant} disabled>
                                {label}
                            </Button>
                        </Example>
                        <Example name="Icon only">
                            <Button variant={variant} size="icon" aria-label={label}>
                                <Icon aria-hidden="true" />
                            </Button>
                        </Example>
                        <Example name="Icon, working">
                            <Button
                                variant={variant}
                                size="icon"
                                aria-label={`${label}, working`}
                                pending
                                tabIndex={-1}
                            >
                                <Icon aria-hidden="true" />
                            </Button>
                        </Example>
                    </div>
                </Group>
            ))}
            <Group title="Long label" note="Wraps inside the space there is.">
                <div className="flex">
                    <Button variant="secondary">
                        Ask Ines for new dates in March and send her the draft contract once more before Thursday
                    </Button>
                </div>
            </Group>
        </Section>
    );
}

export function Fields() {
    return (
        <Section
            id="fields"
            title="Text fields"
            text="The edge is dark enough to find. A refused value says what to do about it."
        >
            <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
                <Field id="field-default" label="Brand" state="Default">
                    <Input id="field-default" placeholder="Name of the brand" autoComplete="off" />
                </Field>
                <Field id="field-filled" label="Brand" state="Filled">
                    <Input id="field-filled" defaultValue="Fern & Field" autoComplete="off" />
                </Field>
                <Field id="field-focus" label="Brand" state="Focus">
                    <Input id="field-focus" defaultValue="Fern &" data-show="focus" tabIndex={-1} autoComplete="off" />
                </Field>
                <Field id="field-error" label="Email" state="Refused">
                    <Input
                        id="field-error"
                        type="email"
                        defaultValue="mara@fernandfield"
                        aria-invalid="true"
                        aria-describedby="field-error-text"
                        autoComplete="off"
                    />
                    <p id="field-error-text" className="flex items-start gap-1.5 text-sm text-danger">
                        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                        The address has no ending. Add one, such as .com.
                    </p>
                </Field>
                <Field id="field-read-only" label="Workspace address" state="Read-only">
                    <Input id="field-read-only" defaultValue="studio-mara" readOnly />
                </Field>
                <Field id="field-disabled" label="Payout account" state="Disabled">
                    <Input id="field-disabled" defaultValue="Not set up yet" disabled />
                </Field>
            </div>
        </Section>
    );
}

function Field({ id, label, state, children }: { id: string; label: string; state: string; children: ReactNode }) {
    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-4">
                <label htmlFor={id} className="text-sm font-semibold">
                    {label}
                </label>
                <span className="text-xs text-foreground-muted">{state}</span>
            </div>
            {children}
        </div>
    );
}

export function States() {
    return (
        <Section
            id="stages"
            title="Stages and badges"
            text="A stage is sewn, one stitch for each step, so you can read it without knowing the colours."
        >
            <Group title="Stages" note="Stage colours appear here and nowhere else.">
                <ul className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-4">
                    {stages.map(({ value }) => (
                        <li key={value} className="flex min-h-11 items-center border-b border-border-subtle">
                            <Stage stage={value} />
                        </li>
                    ))}
                </ul>
            </Group>
            <Group title="Badges" note="A state in one or two words.">
                <div className="flex flex-wrap gap-2">
                    <Badge>Draft</Badge>
                    <Badge variant="accent">New</Badge>
                    <Badge variant="success">
                        <Check aria-hidden="true" />
                        Paid
                    </Badge>
                    <Badge variant="warning">
                        <Clock aria-hidden="true" />
                        Due Thursday
                    </Badge>
                    <Badge variant="danger">
                        <CircleAlert aria-hidden="true" />
                        Overdue
                    </Badge>
                </div>
            </Group>
        </Section>
    );
}
