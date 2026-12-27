// Decides which check suites a change needs, for .github/workflows/changes.yml. A path without a rule needs everything.
// If the list of changes cannot be trusted, the script fails without an answer: the suites then run, and the gate fails.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const NOTHING = { workspace: false, application: false };
const EVERYTHING = { workspace: true, application: true };

// The first match decides.
const RULES = [
    [/^\.github\//, EVERYTHING],
    [/^scripts\/classify-changes\./, EVERYTHING],
    [/^src\//, { workspace: false, application: true }],
    [/^compose(?:\.[^/]+)?\.yaml$/, { workspace: false, application: true }],
    // The client schemas are checked against the recorded answers and against a new recording.
    [/^apps\/prm\/src\/(?:lib\/contracts\/|features\/[^/]+\/api\/schemas\.ts$)/, EVERYTHING],
    [/^(?:apps|packages|scripts)\//, { workspace: true, application: false }],
    [
        /^(?:package\.json|pnpm-workspace\.yaml|pnpm-lock\.yaml|turbo\.json|\.prettierrc\.json)$/,
        { workspace: true, application: false },
    ],
    // Documentation. The link check and the secret scan always run.
    [/\.md$/, NOTHING],
];

// The Vue screens are frozen, so pull requests test them in WebKit only when they change. Main always does.
const VUE =
    /^src\/(?:resources|public|tests\/Browser)\/|^src\/(?:package(?:-lock)?\.json|(?:vite|playwright)\.config\.ts)$/;

/** Each change is one path. `regular` is false for a symbolic link or a submodule, before or after the change. */
export function classify(changes) {
    if (!changes.length) throw new Error('There is no changed file.');
    const needed = { ...NOTHING, webkit: false };
    for (const { path, regular } of changes) {
        const rule = (regular && RULES.find(([pattern]) => pattern.test(path))?.[1]) || EVERYTHING;
        needed.workspace ||= rule.workspace;
        needed.application ||= rule.application;
        needed.webkit ||= !regular || VUE.test(path);
    }
    return needed;
}

/** Reads what a pull request changes. GitHub checks out its merge commit: parent 1 is the base, parent 2 the head. */
function pullRequestChanges(head) {
    const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    const parents = git('rev-list', '--parents', '--max-count=1', 'HEAD').trim().split(' ').slice(1);
    if (parents.length !== 2 || parents[1] !== head) {
        throw new Error('The checkout is not the merge commit of this pull request.');
    }
    // Without rename detection, a moved file is a deletion and an addition, so both paths count.
    const fields = git('diff', '--raw', '-z', '--no-renames', '--no-ext-diff', parents[0], 'HEAD').split('\0');
    if (fields.pop() !== '' || fields.length % 2) throw new Error('The list of changes is incomplete.');
    const changes = [];
    for (let index = 0; index < fields.length; index += 2) {
        const modes = /^:(\d{6}) (\d{6}) /.exec(fields[index]);
        if (!modes || !fields[index + 1]) throw new Error('The list of changes is unreadable.');
        const regular = modes.slice(1).every((mode) => ['000000', '100644', '100755'].includes(mode));
        changes.push({ path: fields[index + 1], regular });
    }
    return changes;
}

function main({ EVENT, PR_HEAD, GITHUB_OUTPUT }) {
    if (!EVENT || !GITHUB_OUTPUT) throw new Error('EVENT and GITHUB_OUTPUT are needed.');
    let needed = { ...EVERYTHING, webkit: true };
    if (EVENT === 'pull_request') {
        const changes = pullRequestChanges(PR_HEAD);
        needed = classify(changes);
        console.log(`Changed files: ${changes.length}`);
        for (const change of changes.slice(0, 50)) {
            const suites = Object.entries(classify([change])).flatMap(([suite, runs]) => (runs ? suite : []));
            console.log(`- ${JSON.stringify(change.path)}: ${suites.join(', ') || 'documentation'}`);
        }
    }
    const lines = Object.entries(needed).map(([suite, runs]) => `${suite}=${runs}`);
    console.log(`Event ${EVENT}: ${lines.join(', ')}`);
    appendFileSync(GITHUB_OUTPUT, `${lines.join('\n')}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    try {
        main(process.env);
    } catch (error) {
        console.error(`Classification failed: ${error.message.split('\n')[0]}`);
        process.exitCode = 1;
    }
}
