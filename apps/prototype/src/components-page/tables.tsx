import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Field } from '@weavdash/ui/field';
import { Notice } from '@weavdash/ui/notice';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Stage, stages, type StageValue } from '@weavdash/ui/stage';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll } from '@weavdash/ui/table';
import { Archive, Bell, Clock, Ellipsis, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { DataTable } from './data-table';
import { Group, Section } from './section';
import { wait } from './wait';

type Lead = { id: string; name: string; next: string; stage: StageValue; due: string; value: number };

const TODAY = '2027-03-02';

const LEADS: Lead[] = [
    {
        id: 'fern',
        name: 'Fern & Field',
        next: 'Send Ines two dates',
        stage: 'negotiating',
        due: '2027-03-02',
        value: 1450,
    },
    {
        id: 'harbour',
        name: 'Harbour Lane Coffee',
        next: 'Check two documents',
        stage: 'onboarded',
        due: '2027-03-04',
        value: 3200,
    },
    {
        id: 'north',
        name: 'Northlight Cameras',
        next: 'Follow up, no answer for 9 days',
        stage: 'pitched',
        due: '2027-02-26',
        value: 640,
    },
    {
        id: 'salt',
        name: 'Salt & Tide Swimwear',
        next: 'Write the first pitch',
        stage: 'lead',
        due: '2027-03-11',
        value: 900,
    },
    {
        id: 'bakery',
        name: 'Landbäckerei Oberschwarzenbachtal',
        next: 'Plan the autumn series',
        stage: 'repeat-client',
        due: '2027-03-19',
        value: 12080.75,
    },
];

const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function Due({ date }: { date: string }) {
    const text = day.format(new Date(date));
    if (date > TODAY) return <span className="whitespace-nowrap">{text}</span>;
    return (
        <Badge variant={date === TODAY ? 'warning' : 'danger'}>
            <Clock aria-hidden="true" />
            {date === TODAY ? 'Today' : `Late, ${text}`}
        </Badge>
    );
}

const position = (stage: StageValue) => stages.findIndex(({ value }) => value === stage);

const COLUMNS: ColumnDef<Lead, unknown>[] = [
    {
        id: 'name',
        accessorKey: 'name',
        header: 'Brand',
        sortingFn: 'text',
        meta: { order: { asc: 'A to Z', desc: 'Z to A' } },
        cell: ({ row: { original } }) => (
            <>
                <span className="wrap-anywhere">{original.name}</span>
                <span className="mt-0.5 block font-normal wrap-anywhere text-foreground-soft">{original.next}</span>
            </>
        ),
    },
    {
        id: 'stage',
        accessorFn: ({ stage }) => position(stage),
        header: 'Stage',
        sortDescFirst: false,
        meta: { order: { asc: 'earliest first', desc: 'latest first' }, className: 'ml-control @3xl:ml-0' },
        cell: ({ row: { original } }) => (
            <Stage stage={original.stage} className="whitespace-normal @3xl:whitespace-nowrap" />
        ),
    },
    {
        id: 'due',
        accessorKey: 'due',
        header: 'Due',
        sortDescFirst: false,
        meta: { order: { asc: 'soonest first', desc: 'latest first' } },
        cell: ({ row: { original } }) => <Due date={original.due} />,
    },
    {
        id: 'value',
        accessorKey: 'value',
        header: 'Value',
        sortDescFirst: true,
        meta: {
            order: { asc: 'lowest first', desc: 'highest first' },
            className: 'ml-auto font-semibold whitespace-nowrap tabular-nums @3xl:text-right',
            headClassName: 'text-right',
        },
        cell: ({ row: { original } }) => euros.format(original.value),
    },
];

const count = (leads: number) => `${leads} ${leads === 1 ? 'lead' : 'leads'}`;

const VIEWS = { rows: 'Leads', loading: 'Still loading', empty: 'Nothing yet', error: 'Failed to load' };
type View = keyof typeof VIEWS;

const PAYMENTS = [
    { date: '2027-02-12', what: 'First half', method: 'Bank transfer', reference: 'HL-2027-0088', amount: 1600 },
    { date: '2027-02-19', what: 'Travel to the roastery', method: 'Card', reference: 'HL-2027-0093', amount: 311.1 },
];

export function Tables() {
    const [view, setView] = useState<View>('rows');
    return (
        <Section
            id="tables"
            title="Tables"
            text="For comparing many records. On a phone each row is stacked, so nothing has to be pushed sideways. The brands are invented."
        >
            <div className="flex flex-col gap-6">
                <Field label="Show the table" className="max-w-56">
                    <Select value={view} onValueChange={(value) => setView(value as View)}>
                        {Object.entries(VIEWS).map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                                {label}
                            </SelectItem>
                        ))}
                    </Select>
                </Field>
                <LeadsTable view={view} onRetry={() => setView('rows')} />
                <Group
                    title="Plain table"
                    note="For a few facts to read. If it is wider than the screen, it scrolls on its own."
                >
                    <TableScroll
                        aria-label="Payments for invoice 2027-014"
                        className="rounded-lg border border-border bg-surface"
                    >
                        <Table aria-label="Payments for invoice 2027-014">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Received</TableHead>
                                    <TableHead>For</TableHead>
                                    <TableHead>Paid by</TableHead>
                                    <TableHead>Reference</TableHead>
                                    <TableHead className="text-right">Amount</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {PAYMENTS.map(({ date, what, method, reference, amount }) => (
                                    <TableRow key={reference}>
                                        <TableCell className="whitespace-nowrap">
                                            {day.format(new Date(date))}
                                        </TableCell>
                                        <TableHead scope="row">{what}</TableHead>
                                        <TableCell className="whitespace-nowrap">{method}</TableCell>
                                        <TableCell className="whitespace-nowrap tabular-nums">{reference}</TableCell>
                                        <TableCell className="text-right font-semibold tabular-nums">
                                            {euros.format(amount)}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableScroll>
                </Group>
            </div>
        </Section>
    );
}

function LeadsTable({ view, onRetry }: { view: View; onRetry: () => void }) {
    const [leads, setLeads] = useState(LEADS);
    const [status, setStatus] = useState('');
    const [archived, setArchived] = useState<Lead[]>([]);
    const [asked, setAsked] = useState<Lead | null>(null);
    const [open, setOpen] = useState(false);
    const title = useRef<HTMLHeadingElement>(null);
    const placeholder = {
        rows: leads.length === 0 && (
            <NoLeads
                onAdd={() => {
                    setLeads(LEADS);
                    setArchived([]);
                }}
            />
        ),
        loading: <LoadingRows label="Loading leads" />,
        empty: <NoLeads onAdd={onRetry} />,
        error: (
            <PageState
                kind="error"
                heading="h4"
                title="The leads could not be loaded"
                actions={
                    <Button variant="secondary" onClick={onRetry}>
                        Load them again
                    </Button>
                }
            >
                Your leads are safe; only showing them failed. If it happens again, tell us the request: 7f3a-91c2.
            </PageState>
        ),
    }[view];

    return (
        <>
            {archived.length > 0 && (
                <Notice
                    kind="done"
                    title={`${count(archived.length)} archived`}
                    actions={
                        <Button
                            variant="secondary"
                            onClick={() => {
                                setLeads([...leads, ...archived]);
                                setStatus(`${count(archived.length)} restored`);
                                setArchived([]);
                                title.current?.focus();
                            }}
                        >
                            Undo
                        </Button>
                    }
                />
            )}
            <DataTable
                title="Open leads"
                noun={['lead', 'leads']}
                columns={COLUMNS}
                rows={leads}
                start={[{ id: 'due', desc: false }]}
                placeholder={placeholder || undefined}
                status={status}
                onStatus={setStatus}
                titleRef={title}
                rowMenu={(lead) => (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={`Actions for ${lead.name}`}>
                                <Ellipsis aria-hidden="true" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setStatus(`Reminder set for ${lead.name}`)}>
                                <Bell aria-hidden="true" />
                                Remind me tomorrow
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                variant="danger"
                                onSelect={() => {
                                    setAsked(lead);
                                    setOpen(true);
                                }}
                            >
                                <Trash2 aria-hidden="true" />
                                Delete this lead
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
                bulkActions={(ids, done) => (
                    <Button
                        variant="secondary"
                        onClick={() => {
                            setLeads(leads.filter(({ id }) => !ids.includes(id)));
                            setArchived(leads.filter(({ id }) => ids.includes(id)));
                            done(`${count(ids.length)} archived`);
                        }}
                    >
                        <Archive aria-hidden="true" />
                        Archive
                    </Button>
                )}
            />
            {/* One for the whole table. It keeps its text while it closes, so the lead is not cleared. */}
            <ConfirmDialog
                open={open}
                onOpenChange={setOpen}
                title={`Delete ${asked?.name}?`}
                description="The lead, its notes and its reminder are deleted. This cannot be undone."
                action="Delete lead"
                onConfirm={async () => {
                    await wait();
                    setLeads((all) => all.filter(({ id }) => id !== asked?.id));
                }}
                onCloseAutoFocus={(event) => {
                    if (leads.some(({ id }) => id === asked?.id)) return;
                    event.preventDefault();
                    title.current?.focus();
                    setStatus(`${asked?.name} deleted`);
                }}
            />
        </>
    );
}

function NoLeads({ onAdd }: { onAdd: () => void }) {
    return (
        <PageState
            kind="empty"
            heading="h4"
            title="No open leads"
            actions={
                <Button variant="secondary" onClick={onAdd}>
                    Add a lead
                </Button>
            }
        >
            A lead is a brand you want to work with. It stays here until you archive it.
        </PageState>
    );
}
