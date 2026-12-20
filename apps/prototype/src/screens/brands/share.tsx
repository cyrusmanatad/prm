import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Textarea } from '@weavdash/ui/textarea';
import { useRef, useState } from 'react';
import { afterDraw } from '../../app/save';
import type { LeadDetail } from '../leads/types';
import { TextLink } from '../shared/text-link';
import type { Words } from '../shared/words';
import type { Desk } from '../programme/desk';
import { holds, onDay } from '../programme/model';
import {
    Consequences,
    EmptyRow,
    focusOn,
    FormSheet,
    notDone,
    PageHead,
    Row,
    Rows,
    useRound,
    useSave,
} from '../programme/parts';
import type { Campaign, Partnership, Programme, SharedLead, ShareInput } from '../programme/types';

const brandOf = ({ brands }: Programme, { brand_id }: Partnership) =>
    brands.find(({ id }) => id === brand_id)?.name ?? '';
export const sharedWith = ({ shared }: Programme, partnership: string, lead: string) =>
    shared.find((row) => row.partnership_id === partnership && row.source_id === lead && row.state === 'active');

/** One lead and the Brands that may see it. It opens from the record of the lead. */
export function ShareLead({
    lead,
    partnerships,
    desk,
    words,
}: {
    lead: LeadDetail;
    partnerships: Partnership[];
    desk: Desk;
    words: Words;
}) {
    const { programme, stop, now, href } = desk;
    const name = lead.brand_name;
    return (
        <>
            <PageHead title={`Share ${name}`}>
                <p>
                    A Brand sees the name you give it here and the stage as it changes. Value, notes and history stay
                    private.
                </p>
                <TextLink href={href(`${words.page}/${lead.id}`)}>Back to {name}</TextLink>
            </PageHead>
            {lead.stage === 'lost' && (
                <p className="mb-4 text-sm font-medium">
                    This {words.one} is lost, so it cannot be shared with another Brand.
                </p>
            )}
            {partnerships.length ? (
                <Rows label="Brands">
                    {partnerships.map((partnership) => {
                        const row = sharedWith(programme, partnership.id, lead.id);
                        return (
                            <Row
                                key={partnership.id}
                                id={partnership.brand_id}
                                name={brandOf(programme, partnership)}
                                detail={
                                    partnership.paused
                                        ? 'This Brand is suspended and sees nothing now.'
                                        : row
                                          ? `Sees it as “${row.display_name}” since ${onDay(row.registered_at, now).replace(/^on /, '')}`
                                          : 'Does not see it'
                                }
                                state={row && <Badge variant="success">Shared</Badge>}
                                action={
                                    stop && (
                                        <SharingActions
                                            {...{ lead, partnership, desk, words }}
                                            row={row}
                                            brand={brandOf(programme, partnership)}
                                        />
                                    )
                                }
                            />
                        );
                    })}
                </Rows>
            ) : (
                <EmptyRow>You are not connected to a Brand yet. A Brand invites you, by email or with a link.</EmptyRow>
            )}
        </>
    );
}

/** Share, change what is shown, or stop. The focus stays with the Brand when one button replaces another. */
export function SharingActions({
    lead,
    row,
    partnership,
    brand,
    desk,
    words,
}: {
    lead: LeadDetail;
    row: SharedLead | undefined;
    partnership: Partnership;
    brand: string;
    desk: Desk;
    words: Words;
}) {
    const [editing, setEditing] = useState(false);
    const [stopping, setStopping] = useState(false);
    const group = useRef<HTMLDivElement>(null);
    const usable = desk.act && !partnership.paused;
    const focusFirst = (event: Event) => {
        event.preventDefault();
        (group.current?.querySelector('button') ?? document.querySelector<HTMLElement>('#main h1'))?.focus();
    };
    return (
        <div ref={group} className="flex flex-wrap gap-1">
            {usable && (row || lead.stage !== 'lost') && (
                <Button
                    variant="secondary"
                    aria-label={
                        row
                            ? `Change what ${brand} sees of ${lead.brand_name}`
                            : `Share ${lead.brand_name} with ${brand}`
                    }
                    onClick={() => setEditing(true)}
                >
                    {row ? 'Change' : 'Share'}
                </Button>
            )}
            {row && (
                <Button
                    variant="ghost"
                    aria-label={`Stop sharing ${lead.brand_name} with ${brand}`}
                    onClick={() => setStopping(true)}
                >
                    Stop sharing
                </Button>
            )}
            <ShareSheet
                open={editing}
                onOpenChange={setEditing}
                onCloseAutoFocus={focusFirst}
                {...{ lead, row, partnership, brand, desk, words }}
            />
            {row && (
                <StopSharing
                    {...{ row, brand, desk, words }}
                    open={stopping}
                    onOpenChange={setStopping}
                    onCloseAutoFocus={focusFirst}
                />
            )}
        </div>
    );
}

export function StopSharing({
    row,
    brand,
    desk,
    words,
    open,
    onOpenChange,
    onCloseAutoFocus,
}: {
    row: SharedLead;
    brand: string;
    desk: Desk;
    words: Words;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    const claims = desk.programme.claims.filter((claim) =>
        claim.leads.some(({ registration_id }) => registration_id === row.id),
    );
    const waiting = claims.some(({ state }) => state === 'pending');
    const granted = claims.some(({ state }) => state === 'approved' || state === 'fulfilled');
    const name = row.display_name;
    return (
        <ConfirmDialog
            open={open}
            onOpenChange={onOpenChange}
            title={`Stop sharing ${name} with ${brand}?`}
            description={
                <Consequences
                    of={[
                        `${brand} can no longer see it or its changes.`,
                        waiting && 'Your claim that rests on it is cancelled.',
                        granted &&
                            `${brand} keeps the name and the stage it had in the claim that it approved. The reward stays.`,
                        `Your own ${words.one} stays as it is, and you can share it again later.`,
                    ]}
                />
            }
            action="Stop sharing"
            onConfirm={async () => {
                const outcome = await desk.stop!.withdraw(row.id, row.version);
                if (outcome.ok) desk.say(`${brand} no longer sees ${name}.`);
                return notDone(outcome, 'Still shared');
            }}
            onCloseAutoFocus={onCloseAutoFocus}
        />
    );
}

/** What a Brand gets to see. Only the stage and a shared contact follow the lead by themselves. */
export function ShareSheet(props: ShareProps) {
    // Each opening starts from what is saved now.
    return <ShareForm key={useRound(props.open)} {...props} />;
}

interface ShareProps {
    /** Null if it is chosen in the form, from `leads`. */
    lead: LeadDetail | null;
    leads?: LeadDetail[];
    row?: SharedLead;
    partnership: Partnership;
    brand: string;
    desk: Desk;
    words: Words;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onCloseAutoFocus?: (event: Event) => void;
}

const NO_CAMPAIGN = 'none';

function ShareForm({
    lead: given,
    leads = [],
    row,
    partnership,
    brand,
    desk,
    words,
    open,
    onOpenChange,
    onCloseAutoFocus,
}: ShareProps) {
    const { programme, act } = desk;
    const save = useSave();
    const [chosen, setChosen] = useState('');
    const lead = given ?? leads.find(({ id }) => id === chosen) ?? null;
    const [form, setForm] = useState<ShareInput>({
        display_name: row?.display_name ?? lead?.brand_name ?? '',
        summary: row?.summary ?? '',
        share_contact: row?.share_contact ?? false,
        campaign_id: row?.campaign?.id ?? null,
    });
    const [version, setVersion] = useState(row?.version ?? 0);
    const [theirs, setTheirs] = useState<SharedLead | null>(null);
    const [errors, setErrors] = useState<{ lead?: string; name?: string }>({});
    const campaigns: Campaign[] = partnership.professional
        ? []
        : programme.campaigns.filter((item) => item.partnership_id === partnership.id && item.status === 'shared');
    const supports =
        row &&
        programme.claims.some(
            (claim) =>
                holds(claim) &&
                claim.leads.some(({ registration_id }) => registration_id === row.id) &&
                programme.offers.some(({ id, campaign_id }) => id === claim.offer_id && campaign_id),
        );
    if (row && save.problem?.kind === 'conflict' && version !== row.version) {
        setVersion(row.version);
        setTheirs(row);
    }
    const change = (next: Partial<ShareInput>) => setForm((now) => ({ ...now, ...next }));

    function submit() {
        const found = {
            ...(!lead && { lead: `Choose a ${words.one}.` }),
            ...(lead && !form.display_name.trim() && { name: `Enter a name for ${brand}.` }),
        };
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first || !lead) {
            afterDraw(() => focusOn(`share-${first}`));
            return;
        }
        void save.run<string | void>(
            () => (row ? act!.updateShared(row.id, version, form, lead) : act!.shareLead(partnership.id, lead, form)),
            () => {
                desk.say(row ? `${brand} sees your changes now.` : `${brand} sees ${form.display_name.trim()} now.`);
                onOpenChange(false);
            },
        );
    }
    const contact = [lead?.contact_name, lead?.contact_email].filter(Boolean).join(', ');
    return (
        <FormSheet
            {...{ open, onOpenChange, save, onCloseAutoFocus }}
            title={row ? `What ${brand} sees` : `Share with ${brand}`}
            description={lead ? lead.brand_name : `Choose which ${words.one} ${brand} may see.`}
            submit={row ? 'Save changes' : `Share ${words.one}`}
            onSubmit={submit}
        >
            {!given && (
                <Field id="share-lead" label={words.One} required error={errors.lead}>
                    <Select
                        placeholder={`Choose a ${words.one}`}
                        value={chosen}
                        onValueChange={(id) => {
                            setChosen(id);
                            setErrors({});
                            change({ display_name: leads.find((item) => item.id === id)?.brand_name ?? '' });
                        }}
                    >
                        {leads.map(({ id, brand_name }) => (
                            <SelectItem key={id} value={id}>
                                {brand_name}
                            </SelectItem>
                        ))}
                    </Select>
                </Field>
            )}
            <Field
                id="share-name"
                label={`Name for ${brand}`}
                required
                error={errors.name}
                hint={
                    theirs && theirs.display_name !== form.display_name
                        ? `Saved by someone else: ${theirs.display_name}`
                        : 'It does not change by itself when you rename it here.'
                }
            >
                <Input
                    maxLength={160}
                    autoComplete="off"
                    value={form.display_name}
                    onChange={(event) => {
                        change({ display_name: event.target.value });
                        setErrors({});
                    }}
                />
            </Field>
            <Field
                label="Summary"
                hint={
                    theirs && theirs.summary !== form.summary
                        ? `Saved by someone else: ${theirs.summary || 'nothing'}`
                        : `What ${brand} should know. Your notes are not sent.`
                }
            >
                <Textarea
                    maxLength={1000}
                    value={form.summary}
                    onChange={(event) => change({ summary: event.target.value })}
                />
            </Field>
            {campaigns.length > 0 && (
                <Field
                    label="Campaign"
                    hint={
                        supports
                            ? 'A claim rests on this lead and its campaign, so the campaign stays.'
                            : 'If it came from a brief of this Brand.'
                    }
                >
                    <Select
                        value={form.campaign_id ?? NO_CAMPAIGN}
                        disabled={supports}
                        onValueChange={(value) => change({ campaign_id: value === NO_CAMPAIGN ? null : value })}
                    >
                        <SelectItem value={NO_CAMPAIGN}>None</SelectItem>
                        {campaigns.map(({ id, title }) => (
                            <SelectItem key={id} value={id}>
                                {title}
                            </SelectItem>
                        ))}
                    </Select>
                </Field>
            )}
            <CheckboxField
                label="Share the contact"
                hint={
                    contact
                        ? `${contact}. ${brand} also sees later changes to it.`
                        : lead
                          ? 'None is entered yet. If you add one, it is shared too.'
                          : 'The name and the email address of the contact.'
                }
            >
                <Checkbox
                    checked={form.share_contact}
                    onCheckedChange={(value) => change({ share_contact: value === true })}
                />
            </CheckboxField>
        </FormSheet>
    );
}
