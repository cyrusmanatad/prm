import { stages, type StageValue } from '@weavdash/ui/stage';
import { dayAndTime } from './format';

export const stageName = (value: string) => stages.find((stage) => stage.value === value)?.label ?? value;
export const isStage = (value: string): value is StageValue => stages.some((stage) => stage.value === value);

/** What a person logs (src/resources/js/features/pipeline/activity.ts). Everything else is recorded by WeavDash. */
export const CONVERSATIONS = ['note', 'call', 'email', 'chat', 'reply'] as const;
export type ConversationKind = (typeof CONVERSATIONS)[number];
export const isConversation = (kind: string): kind is ConversationKind =>
    (CONVERSATIONS as readonly string[]).includes(kind);

const KNOWN: Record<string, string> = {
    note: 'Note logged',
    call: 'Call logged',
    email: 'Email logged',
    chat: 'Chat logged',
    reply: 'Reply received',
    created: 'Added',
    updated: 'Details updated',
    snoozed: 'Next action moved',
};

/** The stages in the fixed sentence that Laravel stores for a move. */
export function stageChange(body: string) {
    const [, from, to] = /^Stage changed from (\S+) to (\S+)\.$/.exec(body) ?? [];
    return from && to ? { from, to } : null;
}

/** One line for an entry of the history: "Moved from Pitched to Negotiating". */
export function eventText({ kind, body }: { kind: string; body: string }, now?: Date): string {
    const change = stageChange(body);
    if (change) return `Moved from ${stageName(change.from)} to ${stageName(change.to)}`;
    const [, moved] = /^Next action moved to (.+)\.$/.exec(body) ?? [];
    if (moved && now) return `Next action moved to ${dayAndTime(new Date(moved), now)}`;
    return KNOWN[kind] ?? 'Updated';
}
