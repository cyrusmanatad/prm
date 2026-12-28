import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { ApiError } from '../../../lib/errors/api-error';
import { id } from '../../../lib/contracts/shared.ts';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { useMoves } from '../api/moves';
import { leadQuery } from '../api/queries';
import { wordsFor } from '../lib/words';
import { accessOf } from '../record/access';
import { RecordView } from '../record/record-view';
import { NotFound, Waiting } from '../record/states';

const route = getRouteApi('/w/$workspaceId/leads/$leadId');

export function LeadRecord() {
    const { leadId } = route.useParams();
    // Laravel answers another text with the same "not found".
    if (!id.safeParse(leadId).success) return <NotFound />;
    return <Lead key={leadId} id={leadId} />;
}

function Lead({ id }: { id: string }) {
    const { api } = useServices();
    const workspace = useWorkspace();
    const { one } = wordsFor(workspace);
    const query = useQuery(leadQuery(api, workspace.scope, id));
    const { data, dataUpdatedAt, error, refetch, isFetching } = query;
    const move = useMoves().find(({ lead }) => lead.id === id);
    const isGone = error instanceof ApiError && error.code === 'not_found';

    const waiting = <Waiting query={query} label={`Loading the ${one}`} title={`This ${one} could not be loaded`} />;
    // A form has details of the lead in it. If this role may not see them, it goes too.
    if (!data && isGone) return <NotFound />;
    if (!data && error instanceof ApiError && error.code === 'forbidden') return waiting;
    // A move that is not settled yet is shown already, also one that began in the list. One of another role is not.
    const isMoving = data !== undefined && move !== undefined && data.entry.version <= move.lead.version;
    const lead = isMoving ? { ...data.entry, stage: move.stage } : (data?.entry ?? null);
    return (
        <>
            {data && error !== null && !isGone && (
                <div className="mb-6">
                    <Notice
                        kind="error"
                        title="This may not be the latest version"
                        actions={
                            <Button variant="secondary" pending={isFetching} onClick={() => void refetch()}>
                                Load it again
                            </Button>
                        }
                    >
                        <p>The {one} could not be loaded again.</p>
                    </Notice>
                </div>
            )}
            <RecordView
                lead={lead}
                instead={waiting}
                access={accessOf(query, data?.canWrite)}
                isGone={isGone}
                // The words for days are those of the moment when it was loaded.
                now={new Date(dataUpdatedAt)}
            />
        </>
    );
}
