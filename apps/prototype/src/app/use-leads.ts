import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { StageValue } from '@weavdash/ui/stage';
import { clock } from '../mock/workspaces';
import { fieldValue, formOf, inputOf, type ReminderInput } from '../screens/leads/model';
import type { LeadDetail, LeadInput, Outcome, Reminder } from '../screens/leads/types';
import type { ConversationKind } from '../screens/shared/events';
import { stageName } from '../screens/shared/events';
import { dayAndTime } from '../screens/shared/format';
import { wordsFor } from '../screens/shared/words';
import { save } from './save';
import { useDesk } from './use-desk';
import { usePlace } from './use-place';

/** What a move means beyond the new place. The product asks for no confirmation, so it is said afterwards. */
const MEANING: Partial<Record<StageValue, string>> = {
    lost: 'Its value no longer counts in your totals.',
    onboarded: 'This does not send the onboarding form.',
};

/** The leads of the workspace with everything a screen can do with them. Each action says itself how it ended. */
export function useLeads() {
    const place = usePlace();
    const { store: open, records, plan } = useDesk();
    const store = open!;
    const words = wordsFor(place.experience === 'professional');
    /** Moves that are not saved yet. The card is in its new place at once. */
    const [moving, setMoving] = useState<Record<string, StageValue>>({});
    /** Writes of one lead run one after the other, so that a quick second move does not conflict with the first. */
    const tails = useRef(new Map<string, Promise<unknown>>());

    const lead = (id: string) => store.get().leads.find((row) => row.id === id);
    const changed = (title: string) => () => ({
        title,
        text: 'Someone else changed it first. You see the latest version now.',
    });

    async function move(id: string, to: StageValue): Promise<void> {
        const name = lead(id)?.brand_name ?? '';
        flushSync(() => setMoving((all) => ({ ...all, [id]: to })));
        const before = tails.current.get(id);
        const run = (async () => {
            await before;
            const from = lead(id)?.stage;
            if (!from || from === to) return;
            await save(() => store.move(id, lead(id)!.version, to), {
                failed: `${name} is still in ${stageName(from)}`,
                again: () => void move(id, to),
                conflict: () => ({
                    title: `${name} is now in ${stageName(lead(id)!.stage)}`,
                    text: 'Someone else moved it before you.',
                    action: { label: `Move to ${stageName(to)}`, run: () => void move(id, to) },
                }),
                done: () => ({
                    kind: 'done',
                    title: `${name} moved to ${stageName(to)}.`,
                    text: MEANING[to],
                    action: { label: 'Move back', run: () => void move(id, from) },
                }),
            });
        })();
        tails.current.set(id, run);
        await run;
        if (tails.current.get(id) !== run) return;
        tails.current.delete(id);
        setMoving(({ [id]: _done, ...others }) => others);
    }

    /** Laravel takes the whole form, also when only the date changes. */
    function setNext(id: string, due: Date | null): Promise<Outcome> {
        const row = lead(id)!;
        const failed = `The next action of ${row.brand_name} was not changed`;
        const input: LeadInput = {
            ...inputOf(formOf(row)),
            next_action_due: due && `${fieldValue(due)}:00`,
        };
        return save(() => store.update(id, lead(id)!.version, input), {
            failed,
            conflict: changed(failed),
            again: () => void setNext(id, due),
            done: () => ({
                kind: 'done',
                title: due ? `Next action set for ${dayAndTime(due, clock)}.` : 'The next action is cleared.',
            }),
        });
    }

    function finishReminder({ id, title }: Reminder, done: boolean): Promise<Outcome> {
        const row = () => store.get().reminders.find((item) => item.id === id);
        const failed = `“${title}” is still ${done ? 'open' : 'done'}`;
        const write = done ? store.finishReminder : store.reopenReminder;
        return save(() => write(id, row()?.version ?? 0), {
            failed,
            conflict: changed(failed),
            again: () => void finishReminder({ ...row()! }, done),
            done: () => ({
                kind: 'done',
                title: done ? `Done: ${title}.` : `“${title}” is open again.`,
                ...(done && { action: { label: 'Undo', run: () => void finishReminder(row()!, false) } }),
            }),
        });
    }

    function moveReminder({ id, title }: Reminder, due: Date): Promise<Outcome> {
        const version = () => store.get().reminders.find((item) => item.id === id)?.version ?? 0;
        const failed = `“${title}” was not moved`;
        return save(() => store.snoozeReminder(id, version(), due), {
            failed,
            conflict: changed(failed),
            again: () => void moveReminder({ id, title } as Reminder, due),
            done: () => ({ kind: 'done', title: `“${title}” moved to ${dayAndTime(due, clock)}.` }),
        });
    }

    return {
        ...place,
        store,
        records,
        plan,
        words,
        now: clock,
        leads: records.leads.map((row): LeadDetail => (moving[row.id] ? { ...row, stage: moving[row.id]! } : row)),
        actions: {
            move,
            setNext,
            finishReminder,
            moveReminder,
            /* These stand in a form or a dialog, which shows a failure itself and keeps what was typed. */
            log: (id: string, kind: ConversationKind, body: string) =>
                store.log(id, lead(id)?.version ?? 0, kind, body),
            update: store.update,
            remove: (id: string) => store.remove(id, lead(id)?.version ?? 0),
            create: store.create,
            addReminder: (id: string, { title, due }: ReminderInput) => store.addReminder(id, title, due),
            updateReminder: ({ id, version }: Reminder, { title, due }: ReminderInput) =>
                store.updateReminder(id, version, title, due),
            removeReminder: ({ id, version }: Reminder) => store.removeReminder(id, version),
        },
    };
}

export type LeadActions = ReturnType<typeof useLeads>['actions'];
