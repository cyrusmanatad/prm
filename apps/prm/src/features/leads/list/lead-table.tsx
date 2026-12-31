import { Link } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { Stage } from '@weavdash/ui/stage';
import { ArrowRightLeft } from 'lucide-react';
import { DataTable, type Column } from '../../../components/data-table/data-table';
import { dueText, money } from '../../../lib/format';
import type { Lead } from '../api/schemas';
import { toggled, type LeadOrder, type LeadSort } from '../lib/search';
import { StageMenu } from '../move/stage-menu';
import { useMove } from '../move/use-move';
import { activityDay } from './model';

type Row = Lead & { workspaceId: string; now: Date };

const COLUMNS: Column<Row>[] = [
    {
        id: 'name',
        header: 'Name',
        cell: ({ row: { original } }) => {
            const contact = original.contact_name ?? original.contact_email;
            return (
                <>
                    {/* The link covers its row. */}
                    <Link
                        to="/w/$workspaceId/leads/$leadId"
                        params={{ workspaceId: original.workspaceId, leadId: original.id }}
                        className="rounded-sm font-semibold wrap-anywhere underline-offset-4 after:absolute after:inset-0 hover:text-primary hover:underline"
                    >
                        {original.brand_name}
                    </Link>
                    {contact && (
                        <span className="block font-normal wrap-anywhere text-foreground-muted">
                            <span className="sr-only">Contact: </span>
                            {contact}
                        </span>
                    )}
                </>
            );
        },
    },
    {
        id: 'stage',
        header: 'Stage',
        meta: { className: '@3xl:w-40' },
        cell: ({ row: { original } }) => <Stage stage={original.stage} />,
    },
    {
        id: 'value',
        header: 'Value',
        meta: { className: 'tabular-nums whitespace-nowrap @3xl:w-32 @3xl:text-right', headClassName: 'text-right' },
        cell: ({ row: { original } }) =>
            original.value_minor === '0' ? (
                <span className="text-foreground-muted">No value</span>
            ) : (
                money({ currency: original.currency, amount_minor: original.value_minor })
            ),
    },
    {
        id: 'next',
        header: 'Next action',
        meta: { className: '@3xl:w-44 @3xl:pl-8', headClassName: 'pl-8', namesItself: true },
        cell: ({ row: { original } }) => <NextAction due={original.next_action_due} now={original.now} />,
    },
    {
        id: 'activity',
        header: 'Last activity',
        meta: { className: 'basis-full @3xl:w-36', namesItself: true },
        cell: ({ row: { original } }) => (
            <span className="text-foreground-soft">
                <span className="text-foreground-muted @3xl:hidden">Last activity: </span>
                {activityDay(new Date(original.last_activity_at), original.now)}
            </span>
        ),
    },
];
/** For one stage of the board, which has the facts of its cards. */
const CARD = COLUMNS.filter(({ id }) => id !== 'stage' && id !== 'activity');
const SORTS: Record<string, LeadSort> = { name: 'brand', next: 'next_action', activity: 'activity' };

/** Late is said, not only coloured. */
function NextAction({ due, now }: { due: string | null; now: Date }) {
    if (!due) return <span className="text-foreground-muted">No next action</span>;
    const at = new Date(due);
    return (
        <>
            <span className="text-foreground-muted @3xl:hidden">Next: </span>
            <span className={at < now ? 'font-semibold text-danger' : 'text-foreground-soft'}>
                {dueText(at, now).replace(/^Since/, 'Due since')}
            </span>
        </>
    );
}

export function LeadTable({
    label,
    leads,
    workspaceId,
    now,
    isBoard = false,
    order,
    loading,
    canWrite,
    onMenu,
}: {
    label: string;
    leads: Lead[];
    workspaceId: string;
    now: Date;
    /** It stands for one column of the board. */
    isBoard?: boolean;
    /** Without it the columns have plain titles. */
    order?: { value: LeadOrder; onChange: (order: LeadOrder) => void };
    loading: boolean;
    canWrite: boolean;
    /** The menu of a row opened or closed. */
    onMenu: (id: string, isOpen: boolean) => void;
}) {
    const { move, isMoving } = useMove();
    return (
        <DataTable<Row>
            label={label}
            columns={isBoard ? CARD : COLUMNS}
            rows={leads.map((lead) => ({ ...lead, workspaceId, now }))}
            {...(order && {
                orders: Object.fromEntries(
                    Object.entries(SORTS).map(([column, sort]) => [
                        column,
                        {
                            current: order.value.sort === sort ? order.value.direction : null,
                            onToggle: () => order.onChange(toggled(order.value, sort)),
                        },
                    ]),
                ),
            })}
            loading={loading}
            {...(canWrite && {
                rowMenu: (lead) => {
                    const pending = isMoving(lead.id);
                    return (
                        <StageMenu
                            lead={lead}
                            pending={pending}
                            align="end"
                            onOpen={(isOpen) => onMenu(lead.id, isOpen)}
                            onMove={(stage) => void move(lead, stage)}
                        >
                            <Button
                                variant="ghost"
                                size="icon"
                                pending={pending}
                                aria-label={`Move ${lead.brand_name}`}
                            >
                                <ArrowRightLeft aria-hidden="true" />
                            </Button>
                        </StageMenu>
                    );
                },
            })}
        />
    );
}
