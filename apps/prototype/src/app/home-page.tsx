import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { brandHome } from '../mock/brand';
import { creatorHome } from '../mock/creator';
import { clock } from '../mock/workspaces';
import { Home } from '../screens/home/home';
import { brandModel, creatorModel, type QueueItem } from '../screens/home/model';
import { focusRow } from '../screens/home/queue';
import { inDays } from '../screens/leads/model';
import { shortDay } from '../screens/shared/format';
import { afterDraw, save } from './save';
import { showMessage } from './messages';
import { readOnlyReasons } from './read-only';
import { useDesk } from './use-desk';
import { usePlace } from './use-place';
import { parseSearch } from './view';

export function HomePage() {
    const { experience, search, view, workspace, account, ended, roleWrites, href } = usePlace();
    const { store, records, hub } = useDesk();
    const navigate = useNavigate();
    const { data, role, state } = view;
    const professional = experience === 'professional';
    const context = { now: clock, allowed: roleWrites, ended, owner: role === 'owner', professional, href };

    const brand = experience === 'brand' ? brandHome(data, role) : null;
    const creator = experience === 'brand' ? null : creatorHome(experience, data, role, records);

    // "Try again" goes away with the error, so the focus moves to the heading of what came back.
    const retried = useRef(false);
    useEffect(() => {
        if (retried.current && state !== 'error') document.querySelector<HTMLElement>('#main h1')?.focus();
        retried.current = false;
    }, [state]);

    const reminder = (id: string) => store?.get().reminders.find((item) => item.id === id);
    const lead = (id: string) => store?.get().leads.find((item) => item.id === id);
    const conflict = (title: string) => () => ({
        title,
        text: 'Someone else changed it first. You see the latest version now.',
    });
    /** The row is back where it was, and so is the focus. */
    const back = (id: string) => afterDraw(() => focusRow(id));

    /** Gap: Home has no `version`. The prototype adds it, because Laravel refuses a change without it. */
    async function finish(item: QueueItem): Promise<boolean> {
        const title = item.reminder!;
        const again = () => void finish(item);
        const { ok } = await save(() => store!.finishReminder(item.id, reminder(item.id)?.version ?? 0), {
            failed: `“${title}” is still open`,
            conflict: conflict(`“${title}” is still open`),
            again,
            done: () => ({
                kind: 'done',
                title: `Done: ${title}.`,
                action: {
                    label: 'Undo',
                    run: () =>
                        void save(() => store!.reopenReminder(item.id, reminder(item.id)?.version ?? 0), {
                            failed: `“${title}” is still done`,
                            conflict: conflict(`“${title}” is still done`),
                            again: () => undefined,
                        }).then(() => back(item.id)),
                },
            }),
        });
        return ok;
    }

    async function move(item: QueueItem, days: number): Promise<boolean> {
        const due = inDays(clock, days);
        const before = reminder(item.id)?.due_at ?? lead(item.id)?.next_action_due;
        const set = (at: Date) => {
            const task = reminder(item.id);
            if (task) return store!.updateReminder(item.id, task.version, task.title, at);
            const { version = 0 } = lead(item.id) ?? {};
            return store!.snooze(item.id, version, at);
        };
        const failed = `${item.moves} was not moved`;
        const { ok } = await save(() => set(due), {
            failed,
            conflict: conflict(failed),
            again: () => void move(item, days),
            done: () => ({
                kind: 'done',
                title: `${item.moves} moved to ${shortDay(due)}.`,
                action: {
                    label: 'Undo',
                    run: () =>
                        void save(() => set(new Date(before!)), {
                            failed,
                            conflict: conflict(failed),
                            again: () => undefined,
                        }).then(() => back(item.id)),
                },
            }),
        });
        return ok;
    }

    return (
        <Home
            key={[workspace.id, data, role, state].join()}
            direction={view.home}
            status={state === 'loading' || state === 'error' ? state : 'ready'}
            readOnly={readOnlyReasons({ experience, ended, roleWrites })}
            firstName={account.name.split(' ')[0] ?? ''}
            now={clock}
            build={(removed) =>
                brand
                    ? brandModel(brand, { ...context, removed })
                    : creatorModel(creator!, hub, { ...context, removed })
            }
            onFinish={finish}
            onMove={move}
            onExport={(name) => showMessage({ kind: 'done', title: `${name}: the prototype does not create files.` })}
            onRetry={() => {
                retried.current = true;
                void navigate({ to: '.', search: parseSearch({ ...search, state: 'normal' }), replace: true });
            }}
        />
    );
}
