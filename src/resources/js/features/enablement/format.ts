import type { BadgeTone } from '../../components/StatusBadge.vue';
import type { ContractStatus, PayoutKind, PayoutSnapshot } from './types';

export const payoutKinds: Record<PayoutKind, string> = {
    bank: 'Bank transfer',
    gcash: 'GCash',
    maya: 'Maya',
    paypal: 'PayPal',
};

export const contractStatuses: Record<ContractStatus, { label: string; tone: BadgeTone }> = {
    awaiting: { label: 'Awaiting signature', tone: 'neutral' },
    submitted: { label: 'Submitted · review', tone: 'warning' },
    changes_requested: { label: 'New copy requested', tone: 'danger' },
    accepted: { label: 'Accepted', tone: 'success' },
};

/** "BPI •••• 4821", "GCash 0917 ••• 8834", "PayPal m•••@example.com". */
export function payoutSummary(payout: Pick<PayoutSnapshot, 'kind' | 'bank_name' | 'masked'>): string {
    return payout.kind === 'bank'
        ? `${payout.bank_name} ${payout.masked}`
        : `${payoutKinds[payout.kind]} ${payout.masked}`;
}

export function fileSize(bytes: number): string {
    return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const fileHref = (kind: 'template' | 'submission', id: string) => `/enablement/files/${kind}/${id}`;

/** POST JSON with the session's XSRF token. Used where a response must not become Inertia page props. */
export async function postJson<T>(
    url: string,
    body: Record<string, unknown>,
): Promise<{ ok: true; data: T } | { ok: false; errors: Record<string, string>; status: number }> {
    const token = decodeURIComponent(
        document.cookie
            .split('; ')
            .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
            ?.split('=')
            .slice(1)
            .join('=') ?? '',
    );
    const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': token },
        body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => ({}));
    if (response.ok) return { ok: true, data: json as T };
    const errors = Object.fromEntries(
        Object.entries((json.errors ?? {}) as Record<string, string[]>).map(([key, value]) => [key, value[0] ?? '']),
    );
    return {
        ok: false,
        errors: Object.keys(errors).length ? errors : { form: json.message ?? 'That did not work. Try again.' },
        status: response.status,
    };
}
