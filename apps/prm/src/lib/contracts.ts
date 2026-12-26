/**
 * Shapes of the API answers that the client itself needs. Written by hand from App\Http\Controllers until the generated
 * contracts of task 5.2 exist. Those replace this file: a Zod schema fits `Schema<T>` as it is.
 */

/** Returns the checked value or throws. An error with Zod's `issues` lets the client report the field names. */
export interface Schema<T> {
    parse(value: unknown): T;
}

type Path = (string | number)[];
type Check<T> = (value: unknown, path: Path) => T;

export class ContractError extends Error {
    readonly issues: { path: Path }[];

    constructor(path: Path) {
        super('The answer does not have the agreed shape.');
        this.issues = [{ path }];
    }
}

const schema = <T>(check: Check<T>): Schema<T> => ({ parse: (value) => check(value, []) });

const primitive =
    <T>(matches: (value: unknown) => value is T): Check<T> =>
    (value, path) => {
        if (!matches(value)) throw new ContractError(path);
        return value;
    };

const string = primitive((value) => typeof value === 'string');
const number = primitive((value) => typeof value === 'number');
const boolean = primitive((value) => typeof value === 'boolean');

const oneOf = <const T extends string>(...allowed: T[]) =>
    primitive((value): value is T => (allowed as unknown[]).includes(value));

const nullable =
    <T>(check: Check<T>): Check<T | null> =>
    (value, path) =>
        value === null ? null : check(value, path);

const list =
    <T>(check: Check<T>): Check<T[]> =>
    (value, path) => {
        if (!Array.isArray(value)) throw new ContractError(path);
        return value.map((item, index) => check(item, [...path, index]));
    };

/** Unknown fields are left out, so that a newer backend can add some. */
const object =
    <T extends object>(fields: { [K in keyof T]: Check<T[K]> }): Check<T> =>
    (value, path) => {
        if (typeof value !== 'object' || value === null) throw new ContractError(path);
        const found = value as Record<string, unknown>;
        return Object.fromEntries(
            Object.entries<Check<unknown>>(fields).map(([key, check]) => [key, check(found[key], [...path, key])]),
        ) as T;
    };

const nextStep = oneOf(
    'sign_in',
    'verify_email',
    'authenticator_setup',
    'authenticator_check',
    'account_closure',
    'google_link',
    'brand_request',
    'invitation',
    'choose_workspace',
    'app',
);
export type NextStep = ReturnType<typeof nextStep>;

const listedWorkspace = {
    id: string,
    name: string,
    kind: oneOf('creator', 'brand'),
    experience: oneOf('partner', 'professional'),
    role: oneOf('owner', 'admin', 'manager', 'member', 'viewer'),
};
const planState = object({
    state: string,
    plan: nullable(object({ name: string, starts_at: string, ends_at: string })),
    usage: list(object({ resource: string, limit: number, used: number })),
});
const workspace = object({ ...listedWorkspace, plan: nullable(planState) });
export type Workspace = ReturnType<typeof workspace>;

const sessionContext = object({
    user: object({
        id: number,
        name: string,
        email: string,
        emailVerified: boolean,
        appearance: oneOf('purple', 'burgundy'),
    }),
    next: nextStep,
    workspace: nullable(workspace),
    workspaceProblem: nullable(oneOf('membership_revoked', 'workspace_suspended')),
    workspaces: list(object(listedWorkspace)),
    features: object({ google: boolean, uploads: boolean, unscannedUploads: boolean }),
    platformAccess: boolean,
});
export type SessionContext = ReturnType<typeof sessionContext>;

/** `GET /session/context` */
export const sessionContextSchema: Schema<SessionContext> = schema(sessionContext);

/** `POST /workspace/enter` */
export const enterAnswerSchema = schema(object({ workspace: nullable(workspace), next: nextStep }));

/** `POST /login`, `/logout`, `/account/authenticator/verify` and `/account/authenticator/recover` */
export const stepAnswerSchema = schema(object({ next: nextStep }));

/** `POST /workspace/select` */
export const messageSchema = schema(object({ message: string }));
