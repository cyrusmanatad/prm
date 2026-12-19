// Fails when a workspace package names a dependency version itself instead of using the catalog in
// pnpm-workspace.yaml, or depends on an app. Needs only Node. src/ is not in the workspace and is never read.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const FOLDERS = ['apps/*', 'packages/*'];
const EXACT = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const EXCEPTIONS = 'scripts/workspace-dependency-exceptions.json';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const unquote = (text) => text.trim().replace(/^(['"])(.*)\1$/, '$2');

/** Reads `packages` and `catalog` from pnpm-workspace.yaml: one plain `- item` or `key: value` per line. */
export function parseWorkspaceFile(text) {
    const folders = [];
    const catalog = new Map();
    let section = '';
    for (const raw of text.split('\n')) {
        const line = raw.replace(/(^|\s)#.*$/, '').trimEnd();
        if (!line) continue;
        if (!/^\s/.test(line) && !line.startsWith('-')) {
            section = line.split(':')[0];
        } else if (section === 'packages') {
            folders.push(unquote(line.trim().replace(/^-/, '')));
        } else if (section === 'catalog') {
            const split = line.lastIndexOf(': ');
            catalog.set(unquote(line.slice(0, split)), unquote(line.slice(split + 2)));
        }
    }
    return { folders, catalog };
}

function readManifests(root) {
    const manifests = [{ file: 'package.json', kind: 'root', json: readJson(path.join(root, 'package.json')) }];
    for (const [folder, kind] of [
        ['apps', 'app'],
        ['packages', 'package'],
    ]) {
        if (!existsSync(path.join(root, folder))) continue;
        for (const entry of readdirSync(path.join(root, folder)).sort()) {
            const file = `${folder}/${entry}/package.json`;
            if (existsSync(path.join(root, file)))
                manifests.push({ file, kind, json: readJson(path.join(root, file)) });
        }
    }
    return manifests;
}

export function checkWorkspace(root) {
    const problems = [];
    const { folders, catalog } = parseWorkspaceFile(readFileSync(path.join(root, 'pnpm-workspace.yaml'), 'utf8'));
    if (folders.join() !== FOLDERS.join()) {
        problems.push(
            `pnpm-workspace.yaml: "packages" must be exactly ${FOLDERS.join(' and ')}, found ${folders.join(', ') || 'nothing'}. src/ stays outside the workspace.`,
        );
    }
    for (const [name, version] of catalog) {
        if (!EXACT.test(version)) {
            problems.push(
                `pnpm-workspace.yaml: catalog entry ${name} is "${version}". Use one exact version, such as 1.2.3.`,
            );
        }
    }

    const manifests = readManifests(root);
    const kinds = new Map(manifests.map(({ json, kind }) => [json.name, kind]));
    const exceptionFile = path.join(root, EXCEPTIONS);
    const exceptions = existsSync(exceptionFile) ? readJson(exceptionFile) : [];
    const used = new Set();
    let declarations = 0;

    for (const { file, json } of manifests) {
        for (const field of FIELDS) {
            for (const [name, version] of Object.entries(json[field] ?? {})) {
                declarations++;
                const where = `${file}: ${field} ${name} is "${version}".`;
                if (kinds.get(name) === 'app') {
                    problems.push(`${where} Nothing may depend on an app; move shared code to a package.`);
                } else if (kinds.has(name)) {
                    if (version !== 'workspace:*') problems.push(`${where} Use "workspace:*" for an internal package.`);
                } else if (version.startsWith('workspace:')) {
                    problems.push(`${where} No workspace package has that name; check the spelling.`);
                } else if (version === 'catalog:') {
                    if (!catalog.has(name)) {
                        problems.push(
                            `${where} The catalog in pnpm-workspace.yaml has no ${name}; add an exact version there.`,
                        );
                    }
                } else {
                    const exception = exceptions.find(
                        (item) => item.file === file && item.dependency === name && item.version === version,
                    );
                    if (exception) {
                        used.add(exception);
                        if (!exception.reason?.trim()) problems.push(`${EXCEPTIONS}: ${file} ${name} has no "reason".`);
                    } else {
                        problems.push(
                            `${where} Put the exact version in the catalog in pnpm-workspace.yaml and write "catalog:" here, or record a reviewed exception in ${EXCEPTIONS}.`,
                        );
                    }
                }
            }
        }
    }
    for (const item of exceptions) {
        if (!used.has(item)) {
            problems.push(`${EXCEPTIONS}: ${item.file} ${item.dependency} ${item.version} matches nothing; remove it.`);
        }
    }
    return { problems, manifests: manifests.length, declarations, exceptions: used.size };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const result = checkWorkspace(fileURLToPath(new URL('../', import.meta.url)));
    if (result.problems.length) {
        console.error(['Workspace dependency check failed:', ...result.problems.map((line) => `- ${line}`)].join('\n'));
        process.exit(1);
    }
    console.log(
        `Workspace dependency check passed: ${result.manifests} manifests, ${result.declarations} declarations, ${result.exceptions} exceptions.`,
    );
}
