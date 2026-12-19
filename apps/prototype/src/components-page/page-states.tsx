import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import type { ReactNode } from 'react';
import { Group, Section } from './section';

export function PageStates() {
    return (
        <Section
            id="states"
            title="Page states"
            text="When something is missing or different, the page says what it is and what you can do. The broken, waiting and unsewn threads are the stitches of the stages."
        >
            <Group title="Instead of the content" note="There is nothing to show.">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-6">
                    <Place>
                        <PageState
                            kind="empty"
                            heading="h4"
                            title="No leads yet"
                            actions={<Button variant="secondary">Add your first lead</Button>}
                        >
                            A lead is a brand you want to work with. Add one before you write to them, so that nothing
                            gets lost.
                        </PageState>
                    </Place>
                    <Place>
                        <PageState
                            kind="error"
                            heading="h4"
                            title="Your leads could not be loaded"
                            actions={<Button variant="secondary">Try again</Button>}
                        >
                            <p>Try again. If it happens once more, tell us the request.</p>
                            <p className="mt-1.5 text-foreground-muted">Request 7f3a-91c2</p>
                        </PageState>
                    </Place>
                    <Place>
                        <PageState
                            kind="paused"
                            heading="h4"
                            title="Sending is paused"
                            actions={<Button variant="secondary">Open your drafts</Button>}
                        >
                            No pitch or follow-up goes out at the moment. You can still write and change drafts.
                        </PageState>
                    </Place>
                    <Place>
                        <LoadingRows label="Loading leads" rows={3} />
                    </Place>
                </div>
            </Group>
            <Group title="Above the content" note="It can still be read.">
                <div className="flex flex-col gap-4">
                    <Notice
                        kind="done"
                        title="The pitch to Fern & Field is archived"
                        actions={<Button variant="secondary">Undo</Button>}
                    />
                    <Notice
                        kind="conflict"
                        title="Jonas changed this lead while you were typing"
                        actions={<Button variant="secondary">Review latest</Button>}
                    >
                        <p>Nothing was saved yet. Your text is still in the form.</p>
                    </Notice>
                    <Notice
                        kind="paused"
                        title="Your plan is paused"
                        actions={<Button variant="secondary">See the plan</Button>}
                    >
                        <p>You can read everything. Adding and changing starts again with the plan.</p>
                    </Notice>
                    <Notice kind="read-only" title="You can look, but not change">
                        <p>Your role here is viewer. Mara Lindqvist or another admin can change it.</p>
                    </Notice>
                    <Notice kind="error" title="The reminder was not saved">
                        <p>The date is in the past. Choose a later one.</p>
                    </Notice>
                </div>
            </Group>
        </Section>
    );
}

function Place({ children }: { children: ReactNode }) {
    return <div className="overflow-hidden rounded-lg border border-border bg-surface">{children}</div>;
}
