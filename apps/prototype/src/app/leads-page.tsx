import { useNavigate, useSearch } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import { useState, type ReactNode } from 'react';
import { registrationsOf } from '../mock/registrations';
import { clock } from '../mock/workspaces';
import { BrandLeads, BrandRecord } from '../screens/leads/brand';
import { AddLead } from '../screens/leads/form';
import { LeadList, type ListProps } from '../screens/leads/list';
import { listLeads, listRegistrations, listSearch, parseFilters, type Filters } from '../screens/leads/model';
import { BackToList, LeadRecord } from '../screens/leads/record';
import type { LeadDetail } from '../screens/leads/types';
import { ReadOnlyNote } from '../screens/shared/read-only-note';
import { wordsFor, type Words } from '../screens/shared/words';
import { AppLink } from './app-link';
import { showMessage } from './messages';
import { afterDraw } from './save';
import { readOnlyReasons } from './read-only';
import { useLeads } from './use-leads';
import { usePlace } from './use-place';
import { parseSearch } from './view';

/** How many rows of a list are loaded, by its address, so that a return finds the same row in the same place. */
const loaded = new Map<string, Record<string, number>>();

function useList(words: Words) {
    const { experience, search, view, area, href } = usePlace();
    const raw: Record<string, unknown> = useSearch({ strict: false });
    const navigate = useNavigate();
    const brand = experience === 'brand';
    const filters = parseFilters(raw, brand);
    const hrefWith = (next: Partial<Filters>) => {
        const all = { ...filters, ...next };
        // The view that is the default stays out of the address.
        const { view: chosen, ...rest } = listSearch({ ...all, due: all.due ? 1 : '', recent: all.recent ? 1 : '' });
        const params = new URLSearchParams(
            Object.entries({ ...(chosen !== (brand ? 'table' : 'board') && { view: chosen }), ...rest }).map(
                ([key, value]) => [key, String(value)],
            ),
        );
        const plain = href(area.id);
        return params.size ? `${plain}${plain.includes('?') ? '&' : '?'}${params.toString()}` : plain;
    };
    const address = hrefWith({});
    const [shown, setShown] = useState(() => ({ address, rows: loaded.get(address) ?? {} }));
    // Other filters are another list, which starts with its first rows.
    if (shown.address !== address) setShown({ address, rows: {} });
    const list: ListProps = {
        words,
        filters,
        hrefWith,
        onChange: (next) => {
            const all = { ...filters, ...next };
            const { view: chosen, ...rest } = listSearch({
                ...all,
                due: all.due ? 1 : '',
                recent: all.recent ? 1 : '',
            });
            void navigate({
                to: '.',
                search: {
                    ...parseSearch({ ...search }),
                    ...(chosen !== (brand ? 'table' : 'board') && { view: chosen }),
                    ...rest,
                },
                replace: true,
                resetScroll: false,
            });
        },
        status: view.state === 'loading' || view.state === 'error' ? view.state : 'ready',
        onRetry: () => {
            document.querySelector<HTMLElement>('#main h1')?.focus();
            void navigate({ to: '.', search: { ...parseSearch({ ...search, state: 'normal' }) }, replace: true });
        },
    };
    return {
        ...list,
        shown: shown.rows,
        onShow: (key: string, count: number) => {
            const rows = { ...shown.rows, [key]: count };
            loaded.set(address, rows);
            setShown({ address, rows });
        },
    };
}

function Frame({ wide, children }: { wide?: boolean; children: ReactNode }) {
    const { experience, ended, roleWrites } = usePlace();
    return (
        <div className={`mx-auto px-4 py-6 sm:px-6 md:py-8 lg:px-8 ${wide ? 'max-w-[96rem]' : 'max-w-6xl'}`}>
            {/* A registered lead is read-only for everyone in a Brand, and its page says so itself. */}
            {experience !== 'brand' &&
                readOnlyReasons({ experience, ended, roleWrites }).map((reason) => (
                    <ReadOnlyNote key={reason.title} {...reason} />
                ))}
            {children}
        </div>
    );
}

/** The leads of a creator: the list, one record, or the form for a new one. */
export function LeadsPage() {
    const { record } = usePlace();
    if (record === 'new') return <AddPage />;
    return record ? <RecordPage key={record} /> : <ListPage />;
}

function ListPage() {
    const { words, leads, now, canWrite, href, actions } = useLeads();
    const list = useList(words);
    return (
        <Frame wide>
            <LeadList
                {...list}
                listing={listLeads(leads, list.filters, now)}
                now={now}
                isEmpty={leads.length === 0}
                addHref={canWrite ? href(`${words.page}/new`) : undefined}
                recordHref={(id) => href(`${words.page}/${id}`)}
                onMove={canWrite ? (id, stage, keep) => void actions.move(id, stage, keep) : undefined}
            />
        </Frame>
    );
}

function RecordPage() {
    const { words, leads, records, record, view, now, canWrite, href, listHref, actions, search } = useLeads();
    const canShare = canWrite && (view.role === 'owner' || view.role === 'admin');
    const navigate = useNavigate();
    /** Stays on the screen until the list is there, while the record is already deleted. */
    const [leaving, setLeaving] = useState<LeadDetail | null>(null);
    const lead = leads.find(({ id }) => id === record) ?? leaving;
    return (
        <Frame>
            <BackToList href={listHref} label={words.Many} />
            <RecordState
                state={view.state}
                words={words}
                listHref={listHref}
                found={lead !== null}
                onRetry={() =>
                    void navigate({
                        to: '.',
                        search: { ...parseSearch({ ...search, state: 'normal' }) },
                        replace: true,
                    })
                }
            >
                {lead && (
                    <LeadRecord
                        lead={lead}
                        reminders={records.reminders.filter(({ pipeline_entry_id }) => pipeline_entry_id === lead.id)}
                        {...{ words, now, canWrite, canShare, href }}
                        actions={{
                            ...actions,
                            remove: (id) => {
                                setLeaving(lead);
                                return actions.remove(id);
                            },
                        }}
                        onDeleted={() => {
                            showMessage({ kind: 'done', title: `${lead.brand_name} is deleted.` }, { stays: true });
                            // The entry of the record is replaced, so that "Back" does not lead to nothing.
                            void navigate({ href: listHref, replace: true });
                        }}
                    />
                )}
            </RecordState>
        </Frame>
    );
}

/** What stands in place of a record that is not there. */
function RecordState({
    state,
    words,
    found,
    listHref,
    onRetry,
    children,
}: {
    state: string;
    words: Words;
    found: boolean;
    listHref: string;
    onRetry: () => void;
    children: ReactNode;
}) {
    if (state === 'loading') {
        return (
            <div className="rounded-lg border border-border bg-surface">
                <h1 className="sr-only">{words.One}</h1>
                <LoadingRows label={`Loading the ${words.one}`} rows={6} />
            </div>
        );
    }
    if (state === 'error') {
        return (
            <PageState
                kind="error"
                heading="h1"
                title={`This ${words.one} did not load`}
                actions={
                    <Button
                        onClick={() => {
                            onRetry();
                            // The button goes away with the error.
                            afterDraw(() => document.querySelector<HTMLElement>('#main h1')?.focus());
                        }}
                    >
                        Try again
                    </Button>
                }
            >
                WeavDash did not answer. The record is safe.
            </PageState>
        );
    }
    if (!found) {
        return (
            <PageState
                kind="empty"
                heading="h1"
                title={`This ${words.one} is not here`}
                actions={
                    <Button asChild variant="secondary">
                        <AppLink back href={listHref}>
                            Back to {words.Many}
                        </AppLink>
                    </Button>
                }
            >
                It may have been deleted, or the address belongs to another workspace.
            </PageState>
        );
    }
    return children;
}

function AddPage() {
    const { words, leads, records, plan, view, workspace, href, listHref, actions } = useLeads();
    const navigate = useNavigate();
    const recordHref = (id: string) => href(`${words.page}/${id}`);
    return (
        <Frame>
            <BackToList href={listHref} label={words.Many} />
            <AddLead
                draftKey={`${workspace.id}/${view.data}`}
                words={words}
                leads={leads}
                // Laravel lets only owners and admins register a lead with a Brand.
                brands={view.role === 'owner' || view.role === 'admin' ? records.brands : []}
                plan={plan}
                cancelHref={listHref}
                recordHref={recordHref}
                onSave={actions.create}
                onAdded={(id, name) => {
                    showMessage(
                        { kind: 'done', title: `${name} is added.`, text: 'Plan what comes next.' },
                        { stays: true },
                    );
                    void navigate({ href: recordHref(id), replace: true });
                }}
            />
        </Frame>
    );
}

/** The leads that partners registered with a Brand. */
export function BrandLeadsPage() {
    const { view, record, listHref, href, search } = usePlace();
    const words = { ...wordsFor(false) };
    const list = useList(words);
    const navigate = useNavigate();
    const all = registrationsOf(view.data);
    if (record) {
        const lead = all.find(({ id }) => id === record);
        return (
            <Frame>
                <BackToList href={listHref} label={words.Many} />
                <RecordState
                    state={view.state}
                    words={words}
                    found={Boolean(lead)}
                    listHref={listHref}
                    onRetry={() =>
                        void navigate({
                            to: '.',
                            search: { ...parseSearch({ ...search, state: 'normal' }) },
                            replace: true,
                        })
                    }
                >
                    {lead && <BrandRecord lead={lead} now={clock} href={href} />}
                </RecordState>
            </Frame>
        );
    }
    return (
        <Frame wide>
            <BrandLeads
                {...list}
                listing={listRegistrations(all, list.filters, clock)}
                all={all}
                now={clock}
                recordHref={(id) => href(`leads/${id}`)}
            />
        </Frame>
    );
}
