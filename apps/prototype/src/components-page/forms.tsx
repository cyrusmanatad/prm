import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { Select, SelectItem } from '@weavdash/ui/select';
import { StageMark, stages } from '@weavdash/ui/stage';
import { Status } from '@weavdash/ui/status';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@weavdash/ui/tabs';
import { Textarea } from '@weavdash/ui/textarea';
import { useRef, useState, type SubmitEvent } from 'react';
import { Example, Group, Section } from './section';
import { wait } from './wait';

export function Fields() {
    return (
        <Section
            id="fields"
            title="Text fields"
            text="The edge is dark enough to find. A refused value says what to do about it, and a hint is there before anything goes wrong."
        >
            <Group title="One line" note="For a name, an address, a date or an amount.">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-6">
                    <Field id="field-default" label="Brand">
                        <Input placeholder="Name of the brand" autoComplete="off" />
                    </Field>
                    <Field label="Brand, with the focus">
                        <Input defaultValue="Fern &" data-show="focus" tabIndex={-1} autoComplete="off" />
                    </Field>
                    <Field label="Agreed fee" hint="Without VAT, in euros." required>
                        <Input inputMode="decimal" defaultValue="1,450.00" autoComplete="off" />
                    </Field>
                    <Field
                        label="Contact email"
                        hint="Where the pitch is sent."
                        error="The address has no ending. Add one, such as .com."
                        required
                    >
                        <Input type="email" defaultValue="mara@fernandfield" autoComplete="off" />
                    </Field>
                    <Field label="Workspace address" hint="Read-only. It cannot change after sign-up.">
                        <Input defaultValue="studio-mara" readOnly />
                    </Field>
                    <Field label="Payout account" hint="Off until your identity is confirmed.">
                        <Input defaultValue="Not set up yet" disabled />
                    </Field>
                </div>
            </Group>
            <Group title="Several lines" note="Grows with the text, up to a limit.">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-6">
                    <Field label="Your pitch" hint="Two or three sentences are enough.">
                        <Textarea defaultValue="I cook with what is in season, and 40,000 people cook along. Your spring range would fit the March recipes." />
                    </Field>
                    <Field label="Note for Ines" error="The note is empty. Write one, or leave the box below unticked.">
                        <Textarea />
                    </Field>
                </div>
            </Group>
        </Section>
    );
}

const TABS = [
    {
        value: 'overview',
        title: 'Overview',
        text: 'Ines asked for dates in March. The draft of the agreement is open.',
    },
    { value: 'leads', title: 'Leads', count: 2, text: 'A spring lookbook and a studio visit.' },
    { value: 'campaigns', title: 'Campaigns', text: 'One campaign, from March to May.' },
    { value: 'rewards', title: 'Rewards', count: 1, text: 'One claim waits for Fern & Field.' },
    { value: 'setup', title: 'Setup', text: 'Contract signed. Payout details are missing.' },
];

export function Choices() {
    return (
        <Section
            id="choices"
            title="Choices and tabs"
            text="A select for one of several, a checkbox for yes or no. Tabs show one part of a record at a time."
        >
            <Group title="Select" note="Type a letter to jump to a choice.">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-6">
                    <Field label="Stage" hint="Where you are with Fern & Field.">
                        <Select defaultValue="negotiating">
                            {stages.map(({ value, label }) => (
                                <SelectItem key={value} value={value}>
                                    <span className="flex items-center gap-2.5">
                                        <StageMark stage={value} />
                                        {label}
                                    </span>
                                </SelectItem>
                            ))}
                        </Select>
                    </Field>
                    <Field label="How you met" hint="Helps you see which places bring work.">
                        <Select placeholder="Choose one">
                            <SelectItem value="pitch">I wrote to them</SelectItem>
                            <SelectItem value="kit">They found my media kit</SelectItem>
                            <SelectItem value="friend">Someone introduced us</SelectItem>
                        </Select>
                    </Field>
                    <Field label="Currency" error="Choose the currency of the agreement." required>
                        <Select placeholder="Choose one">
                            <SelectItem value="eur">Euro</SelectItem>
                            <SelectItem value="gbp">Pound sterling</SelectItem>
                            <SelectItem value="usd" disabled>
                                US dollar, not in your plan
                            </SelectItem>
                        </Select>
                    </Field>
                    <Field label="Owner" hint="Only an owner or admin can change this.">
                        <Select defaultValue="mara" disabled>
                            <SelectItem value="mara">Mara Lindqvist</SelectItem>
                        </Select>
                    </Field>
                </div>
            </Group>
            <Group title="Checkbox" note="The label and the area around the box react too.">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-x-6">
                    <CheckboxField label="Remind me if there is no answer" hint="After 7 days.">
                        <Checkbox defaultChecked />
                    </CheckboxField>
                    <CheckboxField
                        label="The brand has agreed to be named"
                        error="Confirm this before you publish the kit."
                        required
                    >
                        <Checkbox />
                    </CheckboxField>
                    <CheckboxField label="Show my rates in the media kit" hint="Add a rate first.">
                        <Checkbox disabled />
                    </CheckboxField>
                    <CheckboxField label="Two-step sign-in" hint="Required for owners.">
                        <Checkbox disabled defaultChecked />
                    </CheckboxField>
                </div>
                <div className="mt-4 flex flex-wrap gap-4">
                    <Example name="Some of several">
                        <Checkbox aria-label="All documents" checked="indeterminate" />
                    </Example>
                    <Example name="Focus">
                        <Checkbox aria-label="Focused example" data-show="focus" tabIndex={-1} />
                    </Example>
                </div>
            </Group>
            <Group title="Tabs" note="On a phone they scroll sideways, and the current one is in view.">
                <div className="rounded-lg border border-border bg-surface px-5 pt-2 pb-6 sm:px-6">
                    <Tabs defaultValue="overview">
                        <TabsList aria-label="Fern & Field">
                            {TABS.map(({ value, title, count }) => (
                                <TabsTrigger key={value} value={value}>
                                    {title}
                                    {count && <Badge>{count}</Badge>}
                                </TabsTrigger>
                            ))}
                        </TabsList>
                        {TABS.map(({ value, text }) => (
                            <TabsContent key={value} value={value}>
                                <p className="text-sm text-foreground-soft">{text}</p>
                            </TabsContent>
                        ))}
                    </Tabs>
                </div>
            </Group>
        </Section>
    );
}

type Errors = { brand?: string; stage?: string };

/**
 * How the parts work together: the first save finds a conflict, which keeps the input, and the next one succeeds. Both
 * are invented here.
 */
export function WholeForm() {
    const form = useRef<HTMLFormElement>(null);
    const [errors, setErrors] = useState<Errors>({});
    const [step, setStep] = useState<'edit' | 'saving' | 'conflict' | 'reviewed' | 'saved'>('edit');

    async function save(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (step === 'saving') return;
        const data = new FormData(event.currentTarget);
        const text = (name: string) => {
            const value = data.get(name);
            return typeof value === 'string' ? value.trim() : '';
        };
        const found: Errors = {
            ...(!text('brand') && { brand: 'Enter the name of the brand.' }),
            ...(!text('stage') && { stage: 'Choose where you are with this brand.' }),
        };
        setErrors(found);
        const [first] = Object.keys(found);
        if (first) {
            document.getElementById(`lead-${first}`)?.focus();
            return;
        }
        const reviewed = step === 'reviewed' || step === 'saved';
        setStep('saving');
        await wait();
        setStep(reviewed ? 'saved' : 'conflict');
    }

    return (
        <Section
            id="form"
            title="A whole form"
            text="Save it empty, then fill it in and save again. Errors stand at their field and the first one gets the focus. The first full save meets a conflict, and what you typed stays."
        >
            <form
                ref={form}
                noValidate
                onSubmit={(event) => void save(event)}
                aria-labelledby="lead-form-title"
                className="max-w-2xl rounded-lg border border-border bg-surface"
            >
                <h3 id="lead-form-title" className="border-b border-border px-5 py-4 text-lg sm:px-6">
                    Edit lead
                </h3>
                <div className="flex flex-col gap-5 px-5 py-6 sm:px-6">
                    {step === 'conflict' && (
                        <Notice
                            kind="conflict"
                            title="Jonas changed this lead while you were typing"
                            actions={
                                <Button
                                    variant="secondary"
                                    onClick={() => {
                                        setStep('reviewed');
                                        document.getElementById('lead-brand')?.focus();
                                    }}
                                >
                                    Review the latest version
                                </Button>
                            }
                        >
                            <p>Nothing was saved yet. Your text is still in the form.</p>
                        </Notice>
                    )}
                    <div className="grid gap-5 sm:grid-cols-2">
                        <Field id="lead-brand" label="Brand" error={errors.brand} required>
                            <Input name="brand" autoComplete="off" />
                        </Field>
                        <Field id="lead-stage" label="Stage" error={errors.stage} required>
                            <Select name="stage" placeholder="Choose a stage">
                                {stages.map(({ value, label }) => (
                                    <SelectItem key={value} value={value}>
                                        {label}
                                    </SelectItem>
                                ))}
                            </Select>
                        </Field>
                    </div>
                    <Field label="Next step" hint="What you want to do, in your own words.">
                        <Textarea name="next" />
                    </Field>
                    <CheckboxField label="Remind me on Thursday">
                        <Checkbox name="remind" />
                    </CheckboxField>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t border-border px-5 py-4 sm:px-6">
                    {step === 'saved' && (
                        // Also said by Status.
                        <p aria-hidden="true" className="text-sm font-medium text-success">
                            Lead saved
                        </p>
                    )}
                    <Status>{{ saving: 'Saving the lead…', saved: 'Lead saved' }[step as string]}</Status>
                    <Button type="submit" pending={step === 'saving'}>
                        Save lead
                    </Button>
                </div>
            </form>
        </Section>
    );
}
