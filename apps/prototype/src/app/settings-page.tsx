import { Badge } from '@weavdash/ui/badge';
import { teamOf } from '../mock/team';
import { BackToList } from '../screens/leads/record';
import { TeamConcept } from '../screens/settings/team';
import { TextLink } from '../screens/shared/text-link';
import { AreaState } from './area-frame';
import { useHeld } from './use-areas';
import { usePlace } from './use-place';

/** Settings stays open when the workspace is suspended. Only Team is drawn, as a concept. */
export function SettingsPage() {
    const { record, href, listHref } = usePlace();
    return (
        <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 md:py-8 lg:px-8">
            {record === undefined ? (
                <Overview />
            ) : (
                <>
                    <BackToList href={listHref} label="Settings" />
                    <AreaState
                        heading="Team"
                        many="members"
                        missing={
                            record !== 'team' && {
                                title: 'There is no such setting',
                                back: { text: 'Back to Settings', href: href('settings') },
                            }
                        }
                    >
                        <TeamPage />
                    </AreaState>
                </>
            )}
        </div>
    );
}

function TeamPage() {
    const { workspace, view, experience } = usePlace();
    const desk = teamOf(workspace.id, view.role);
    const team = useHeld(desk, desk.get());
    return (
        <TeamConcept
            team={team}
            experience={experience}
            workspace={workspace.name}
            manages={view.role === 'owner' && view.state !== 'paused'}
            desk={desk}
        />
    );
}

const LATER = [
    { name: 'Your account', text: 'Name, password and the second step at sign-in.' },
    { name: 'Workspace', text: 'Its name.' },
    { name: 'Privacy', text: 'Exporting and closing the workspace, and letting support in.' },
];

function Overview() {
    const { href, experience } = usePlace();
    const later =
        experience === 'professional'
            ? [...LATER, { name: 'Plan', text: 'What the subscription includes and how long it runs.' }]
            : LATER;
    return (
        <>
            <h1 tabIndex={-1} className="mb-5 outline-none">
                Settings
            </h1>
            <div className="rounded-lg border border-border bg-surface px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-base">Team</h2>
                    <Badge variant="warning">Concept</Badge>
                </div>
                <p className="mt-1 text-foreground-soft">
                    Members, roles and invitations. WeavDash does not have this yet.
                </p>
                <TextLink href={href('settings/team')}>Open the concept</TextLink>
            </div>
            <section aria-labelledby="settings-later" className="mt-8">
                <h2 id="settings-later" className="text-base">
                    In WeavDash today, not drawn in this prototype
                </h2>
                <dl className="mt-2">
                    {later.map(({ name, text }) => (
                        <div
                            key={name}
                            className="grid gap-x-6 border-t border-border-subtle py-3 first:border-t-0 sm:grid-cols-[9rem_minmax(0,1fr)]"
                        >
                            <dt className="font-semibold">{name}</dt>
                            <dd className="text-foreground-soft">{text}</dd>
                        </div>
                    ))}
                </dl>
            </section>
        </>
    );
}
