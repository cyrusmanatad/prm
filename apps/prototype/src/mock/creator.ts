import { stages } from '@weavdash/ui/stage';
import type { Experience, Role, View, Volume } from '../app/view';
import type { CreatorHome, ProfessionalHub } from '../screens/home/types';
import { totalsOf } from '../screens/leads/model';
import type { Records } from '../screens/leads/types';
import { stamp, startRecords } from './leads';
import { clock } from './workspaces';

type Creator = Exclude<Experience, 'brand'>;
const ONBOARDING: Record<Creator, string> = { partner: 'Brand details', professional: 'Project intake' };

/** A day is 24 hours here, as in App\Services\ProfessionalHub. */
const DAY = 86_400_000;
const CONVERSATION = /^(note|call|email|chat|reply)$/;

/** App\Services\PortalHome, worked out from the same records as every other screen. */
export function creatorHome(
    experience: Creator,
    volume: Volume,
    role: Role,
    { leads, reminders }: Records = startRecords(experience, volume),
): CreatorHome {
    const professional = experience === 'professional';
    const name = (id: string | null) => leads.find((lead) => lead.id === id)?.brand_name ?? null;
    const now = stamp(clock);
    const tomorrow = stamp(new Date(clock.getTime() + DAY));
    const due = reminders
        .filter(({ completed_at, due_at }) => !completed_at && due_at < tomorrow)
        .sort((a, b) => a.due_at.localeCompare(b.due_at));
    const leadsDue = leads
        .filter(({ next_action_due }) => next_action_due && next_action_due <= now)
        .sort((a, b) => a.next_action_due!.localeCompare(b.next_action_due!));
    const submitted = leads
        .filter(({ onboarding }) => onboarding?.status === 'submitted')
        .sort((a, b) => b.onboarding!.submitted_at!.localeCompare(a.onboarding!.submitted_at!));
    const open = leads.filter(({ stage }) => stage !== 'lost');

    return {
        tasks: {
            reminders: due.slice(0, 6).map(({ id, title, due_at, pipeline_entry_id, version }) => ({
                id,
                title,
                due_at,
                lead: name(pipeline_entry_id),
                entry_id: pipeline_entry_id,
                version,
            })),
            reminderTotal: due.length,
            onboarding: submitted.slice(0, 6).map(({ brand_name, onboarding }) => ({
                id: onboarding!.id,
                label: ONBOARDING[experience],
                lead: brand_name,
                submitted_at: onboarding!.submitted_at,
            })),
            onboardingTotal: submitted.length,
            leadsDue: leadsDue.length,
            dueLeads: leadsDue.slice(0, 5).map(({ id, brand_name, next_action_due, version }) => ({
                id,
                name: brand_name,
                next_action_due: next_action_due!,
                version,
            })),
            // Drafts belong to the person who wrote them, and a viewer cannot write one.
            approvals: role === 'viewer' ? 0 : { empty: 0, normal: 2, busy: 5 }[volume],
        },
        metrics: {
            openLeads: open.length,
            openValue: totalsOf(open),
            partnerships: professional ? null : { empty: 0, normal: 3, busy: 12 }[volume],
        },
        stages: stages.map(({ value }) => {
            const rows = leads.filter(({ stage }) => stage === value);
            return { value, count: rows.length, totals: totalsOf(rows) };
        }),
        recent: [...leads]
            .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
            .slice(0, 5)
            .map(({ id, brand_name, stage, currency, value_minor, next_action_due, updated_at }) => ({
                id,
                name: brand_name,
                stage,
                currency,
                value_minor,
                next_action_due,
                updated_at,
            })),
        // Conversations arrive without their text; changes arrive as a fixed sentence.
        activity: leads
            .flatMap((lead) =>
                lead.activities.map(({ id, kind, body, occurred_at }) => ({
                    id,
                    kind,
                    entry_id: lead.id,
                    name: lead.brand_name,
                    body: CONVERSATION.test(kind) ? '' : body,
                    occurred_at,
                })),
            )
            .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
            .slice(0, 10),
        profilePublished: volume === 'busy',
    };
}

export function professionalHub(
    volume: Volume,
    role: Role,
    state: View['state'],
    /** How many records there are now, and whether the plan has room for one more client. */
    {
        clients = { empty: 0, normal: 16, busy: 169 }[volume],
        full = false,
        requests = { empty: 0, normal: 9, busy: 41 }[volume],
        invoices = {
            drafts: { empty: 0, normal: 3, busy: 17 }[volume],
            dueWeek: { empty: 0, normal: 1, busy: 4 }[volume],
        },
        payments = { empty: 0, normal: 6, busy: 88 }[volume],
    } = {},
): ProfessionalHub {
    const used = { empty: [clients, 0, requests], normal: [clients, 22, requests], busy: [clients, 180, requests] }[
        volume
    ];
    const limits = { empty: [50, 100, 25], normal: [50, 100, 25], busy: [200, 400, 50] }[volume];
    const owner = role === 'owner';
    return {
        subscription: {
            state: state === 'paused' ? 'expired' : 'active',
            plan: {
                name: volume === 'busy' ? 'Professional Plus pilot' : 'Professional pilot',
                ends_at: state === 'paused' ? '2026-12-15T00:00:00' : '2027-06-30T00:00:00',
            },
            usage: ['pipeline_entries', 'brand_contacts', 'onboarding_requests'].map((resource, index) => ({
                resource,
                used: used[index] ?? 0,
                limit: full && index === 0 ? clients : (limits[index] ?? 0),
            })),
        },
        invoices: owner ? invoices : null,
        payments: owner ? payments : null,
    };
}
