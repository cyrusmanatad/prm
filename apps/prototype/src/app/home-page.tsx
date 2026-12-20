import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { brandHome } from '../mock/brand';
import { creatorHome } from '../mock/creator';
import { clock } from '../mock/workspaces';
import { Home } from '../screens/home/home';
import { brandModel, creatorModel, type QueueItem } from '../screens/home/model';
import { focusRow } from '../screens/home/queue';
import { inDays, withNext } from '../screens/leads/model';
import { shortDay } from '../screens/shared/format';
import { afterDraw, save } from './save';
import { showMessage } from './messages';
import { readOnlyReasons } from './read-only';
import { useAreas } from './use-areas';
import { useDesk } from './use-desk';
import { usePlace } from './use-place';
import { parseSearch } from './view';
import { withBrandNews } from './programme-names';

export function HomePage() {
    const { experience, search, view, workspace, account, ended, roleWrites, href } = usePlace();
    const { store, records, hub, programme } = useDesk();
    const { presence } = useAreas();
    const navigate = useNavigate();
    const { data, role, state } = view;
    const professional = experience === 'professional';
    const context = { now: clock, allowed: roleWrites, ended, owner: role === 'owner', professional, href };

    const brand = experience === 'brand' ? brandHome(data, role, programme) : null;
    const creator =
        experience === 'brand'
            ? null
            : {
                  ...creatorHome(experience, data, role, records),
                  profilePublished: presence.kit?.published ?? false,
              };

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
        const version = () => reminder(item.id)?.version ?? 0;
        const reopen = async () => {
            const failed = `“${title}” is still done`;
            await save(() => store!.reopenReminder(item.id, version()), {
                failed,
                conflict: conflict(failed),
                again: () => void reopen(),
            });
            back(item.id);
        };
        const failed = `“${title}” is still open`;
        const { ok } = await save(() => store!.finishReminder(item.id, version()), {
            failed,
            conflict: conflict(failed),
            again: () => void finish(item),
            done: () => ({
                kind: 'done',
                title: `Done: ${title}.`,
                action: { label: 'Undo', run: () => void reopen() },
            }),
        });
        return ok;
    }

    async function move(item: QueueItem, days: number): Promise<boolean> {
        const due = inDays(clock, days);
        const before = new Date((reminder(item.id)?.due_at ?? lead(item.id)?.next_action_due)!);
        const failed = `${item.moves} was not moved`;
        /** The old date can be in the past. Only the full update takes that, snoozing does not. */
        const set = (at: Date, how: 'snooze' | 'update') => {
            const task = reminder(item.id);
            if (task)
                return how === 'snooze'
                    ? store!.snoozeReminder(task.id, task.version, at)
                    : store!.updateReminder(task.id, task.version, task.title, at);
            const row = lead(item.id);
            return how === 'snooze' || !row
                ? store!.snooze(item.id, row?.version ?? 0, at)
                : store!.update(row.id, row.version, withNext(row, at));
        };
        const undo = async () => {
            await save(() => set(before, 'update'), {
                failed: `${item.moves} was not moved back`,
                conflict: conflict(`${item.moves} was not moved back`),
                again: () => void undo(),
            });
            back(item.id);
        };
        const { ok } = await save(() => set(due, 'snooze'), {
            failed,
            conflict: conflict(failed),
            again: () => void move(item, days),
            done: () => ({
                kind: 'done',
                title: `${item.moves} moved to ${shortDay(due)}.`,
                action: { label: 'Undo', run: () => void undo() },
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
                    : withBrandNews(creatorModel(creator!, hub, { ...context, removed }), programme, workspace.id, href)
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
