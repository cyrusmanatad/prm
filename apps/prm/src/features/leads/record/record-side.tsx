import { Badge } from '@weavdash/ui/badge';
import { useId, type ComponentProps, type ReactNode, type Ref } from 'react';
import { dayAndTime } from '../../../lib/format';
import type { LeadDetail } from '../api/schemas.ts';
import type { Words } from '../lib/words';

const ONBOARDING: Record<
    NonNullable<LeadDetail['onboarding']>['status'],
    { label: string; variant: NonNullable<ComponentProps<typeof Badge>['variant']> }
> = {
    draft: { label: 'Invited', variant: 'neutral' },
    submitted: { label: 'Awaiting review', variant: 'warning' },
    correction: { label: 'Correction requested', variant: 'neutral' },
    accepted: { label: 'Accepted', variant: 'success' },
    revoked: { label: 'Revoked', variant: 'danger' },
};

/** What belongs to the relationship and changes rarely. */
export function RecordSide({
    lead: { notes, onboarding, sharing },
    words,
    now,
    headingRef,
}: {
    lead: LeadDetail;
    words: Words;
    now: Date;
    headingRef: Ref<HTMLHeadingElement>;
}) {
    const day = (date: string) => dayAndTime(new Date(date), now).split(',')[0];
    return (
        <aside
            aria-label="Notes and onboarding"
            className="grid content-start gap-x-10 gap-y-7 md:grid-cols-2 xl:grid-cols-1"
        >
            <Part title="Private notes" headingRef={headingRef}>
                {notes ? (
                    <p className="text-sm wrap-anywhere whitespace-pre-line">{notes}</p>
                ) : (
                    <Quiet>None. Only your workspace would read them.</Quiet>
                )}
            </Part>
            <Part title="Onboarding">
                {onboarding ? (
                    <div className="flex flex-col items-start gap-1.5 text-sm">
                        <Badge variant={ONBOARDING[onboarding.status].variant}>
                            {ONBOARDING[onboarding.status].label}
                        </Badge>
                        <span className="text-foreground-soft">Started {day(onboarding.created_at)}</span>
                    </div>
                ) : (
                    <Quiet>Not started.</Quiet>
                )}
            </Part>
            <Part title="Shared with Brands">
                {sharing.length ? (
                    <ul className="flex flex-col gap-3 text-sm wrap-anywhere">
                        {sharing.map(({ brand_name, registered_at, paused, campaign }, index) => (
                            <li key={index}>
                                <span className="font-semibold">{brand_name}</span>
                                <span className="block text-foreground-soft">Since {day(registered_at)}</span>
                                {campaign && <span className="block">Campaign: {campaign.title}</span>}
                                <span className="block text-foreground-muted">
                                    {paused
                                        ? 'The partnership is paused, so it sees nothing now.'
                                        : 'Sees the stage as it changes, the name you shared, and a summary and the contact if you chose that. Value, notes and history stay private.'}
                                </span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Quiet>Not shared. No Brand sees this {words.one}.</Quiet>
                )}
            </Part>
        </aside>
    );
}

const Quiet = ({ children }: { children: ReactNode }) => <p className="text-sm text-foreground-muted">{children}</p>;

function Part({
    title,
    headingRef,
    children,
}: {
    title: string;
    headingRef?: Ref<HTMLHeadingElement>;
    children: ReactNode;
}) {
    const id = useId();
    return (
        <section aria-labelledby={id} className="min-w-0 border-t border-border pt-3">
            <h2
                id={id}
                ref={headingRef}
                tabIndex={headingRef ? -1 : undefined}
                className="mb-1.5 rounded-sm font-sans text-sm font-semibold text-foreground-soft"
            >
                {title}
            </h2>
            {children}
        </section>
    );
}
