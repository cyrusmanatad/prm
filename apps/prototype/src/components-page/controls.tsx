import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { TextLink } from '@weavdash/ui/link';
import { Stage, stages } from '@weavdash/ui/stage';
import { Archive, Check, CircleAlert, Clock, Send, Trash2 } from 'lucide-react';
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
            <Group title="Text link" note="Leads to another place. A button does something here.">
                <p className="text-sm text-foreground-soft">
                    Ines wrote twice this week. <TextLink href="#tables">See all open leads</TextLink>
                </p>
            </Group>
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
