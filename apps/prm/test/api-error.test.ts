import { expect, test } from 'vitest';
import { ApiError, codeOfStatus, REACTIONS, SERVER_CODES, type ErrorCode } from '../src/lib/errors/api-error';

const error = (code: ErrorCode, status: number | null, method = 'GET') =>
    new ApiError({
        code,
        status,
        method,
        message: 'Text of the server',
        requestId: 'server-id',
        route: '/pipeline/{id}',
    });

test('the client knows exactly the codes of Laravel', () => {
    const [source] = Object.values(
        import.meta.glob<string>('../../../src/app/Http/ErrorCode.php', {
            query: '?raw',
            import: 'default',
            eager: true,
        }),
    );
    const cases = [...(source ?? '').matchAll(/^ {4}case \w+ = '(\w+)';/gm)].map(([, code]) => code);
    expect(cases.length).toBeGreaterThan(20);
    expect([...SERVER_CODES].sort()).toEqual(cases.sort());
});

test.each([
    ['end_session', ['unauthenticated', 'account_suspended']],
    ['leave_workspace', ['membership_revoked', 'workspace_suspended', 'workspace_mismatch', 'workspace_required']],
    ['reload_session', ['email_unverified', 'owner_mfa_required', 'account_closing', 'forbidden']],
    ['refresh_token', ['csrf_expired']],
])('the session reacts with %s to its codes only', (reaction, codes) => {
    const found = Object.entries(REACTIONS).flatMap(([code, value]) => (value === reaction ? [code] : []));
    expect(found.sort()).toEqual(codes.sort());
});

test.each([
    [400, 'validation_failed'],
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [405, 'not_found'],
    [409, 'conflict'],
    [413, 'validation_failed'],
    [419, 'csrf_expired'],
    [422, 'validation_failed'],
    [429, 'rate_limited'],
    [500, 'server_error'],
    [502, 'server_error'],
    [503, 'unavailable'],
])('status %i without a known code counts as %s, as in Laravel', (status, code) => {
    expect(codeOfStatus(status)).toBe(code);
});

test('technical texts of the server are replaced and useful ones are kept', () => {
    for (const code of ['server_error', 'csrf_expired', 'unauthenticated', 'not_found', 'rate_limited'] as const) {
        expect(error(code, 500).message).not.toContain('Text of the server');
    }
    for (const code of ['validation_failed', 'quota_exceeded', 'mail_paused', 'workspace_suspended'] as const) {
        expect(error(code, 422).message).toBe('Text of the server');
    }
    expect(new ApiError({ code: 'forbidden', status: 403, method: 'GET', requestId: 'x', route: '/' }).message).toBe(
        'You do not have access to this.',
    );
});

test('only a network failure and 502, 503 and 504 are temporary', () => {
    expect(error('network', null).isTemporary).toBe(true);
    for (const status of [502, 503, 504]) expect(error('unavailable', status).isTemporary).toBe(true);
    for (const status of [401, 404, 409, 419, 422, 429, 500]) {
        expect(error('server_error', status).isTemporary).toBe(false);
    }
    expect(error('timeout', null).isTemporary).toBe(false);
});

test('the outcome of a write is unknown without a usable answer', () => {
    expect(error('network', null, 'POST').isOutcomeUnknown).toBe(true);
    expect(error('timeout', null, 'POST').isOutcomeUnknown).toBe(true);
    expect(error('unavailable', 504, 'POST').isOutcomeUnknown).toBe(true);
    expect(error('unexpected_answer', 200, 'POST').isOutcomeUnknown).toBe(true);
    expect(error('validation_failed', 422, 'POST').isOutcomeUnknown).toBe(false);
    expect(error('workspace_changed', null, 'POST').isOutcomeUnknown).toBe(false);
    expect(error('network', null, 'GET').isOutcomeUnknown).toBe(false);
});

test('diagnostics hold no text of the server', () => {
    expect(error('forbidden', 403).diagnostics).toEqual({
        code: 'forbidden',
        status: 403,
        requestId: 'server-id',
        method: 'GET',
        route: '/pipeline/{id}',
        fields: [],
    });
});
