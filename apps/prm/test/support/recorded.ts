import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface Recorded {
    status: number;
    headers: Record<string, string>;
    body: unknown;
}

interface Fixture {
    request: { workspace: string | null };
    response: Recorded;
}

/** The workspace of `get-session-context/success`. */
export const WORKSPACE = '00000000-0000-4000-8000-000000000001';

/**
 * An answer that Laravel really gave, from `contracts/fixtures`, such as `get-pipeline/success`. Each file numbers its
 * IDs anew, so the workspace is replaced by the one that is asked for.
 */
export function recorded(name: string, workspace: string | null = WORKSPACE): Recorded {
    const file = fileURLToPath(new URL(`../../../../contracts/fixtures/${name}.json`, import.meta.url));
    const text = readFileSync(file, 'utf8');
    const { request } = JSON.parse(text) as Fixture;
    const own = request.workspace && workspace ? text.replaceAll(request.workspace, workspace) : text;
    return (JSON.parse(own) as Fixture).response;
}
