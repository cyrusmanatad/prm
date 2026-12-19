import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

function findUp(start, name) {
    for (let dir = start; ; dir = path.dirname(dir)) {
        if (existsSync(path.join(dir, name))) return dir;
        if (path.dirname(dir) === dir) return null;
    }
}

/** Workspace packages by name, with their kind: `app` or `package`. */
function readWorkspace(root) {
    const found = new Map();
    for (const [folder, kind] of [
        ['apps', 'app'],
        ['packages', 'package'],
    ]) {
        const parent = path.join(root, folder);
        if (!existsSync(parent)) continue;
        for (const entry of readdirSync(parent)) {
            const manifest = path.join(parent, entry, 'package.json');
            if (existsSync(manifest)) found.set(readJson(manifest).name, { kind, manifest: readJson(manifest) });
        }
    }
    return found;
}

function isExported(manifest, subpath) {
    const { exports } = manifest;
    if (exports === undefined) return false;
    if (typeof exports === 'string') return subpath === '.';
    return Object.keys(exports).some((key) => {
        const [start, end] = key.split('*');
        return end === undefined
            ? key === subpath
            : subpath.length > start.length + end.length && subpath.startsWith(start) && subpath.endsWith(end);
    });
}

const declares = (manifest, name) =>
    ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].some(
        (field) => manifest[field]?.[name] !== undefined,
    );

/**
 * Apps and packages reach each other only through declared package interfaces:
 * nobody imports an app, a relative path never leaves its own package, and an internal package
 * must be declared in package.json and imported through its `exports`.
 */
export const workspaceImports = {
    meta: {
        type: 'problem',
        schema: [],
        messages: {
            app: '"{{name}}" is an app. Apps and packages never import an app; move shared code to a package.',
            outside: '"{{source}}" leaves this package. Import the other package by name instead.',
            undeclared: '"{{name}}" is not declared in {{owner}}/package.json. Add it as "workspace:*".',
            hidden: '"{{source}}" is not in the "exports" of {{name}}. Import a declared path or add one there.',
        },
    },
    create(context) {
        const packageRoot = findUp(path.dirname(context.filename), 'package.json');
        const workspaceRoot = packageRoot && findUp(packageRoot, 'pnpm-workspace.yaml');
        if (!workspaceRoot) return {};
        const own = readJson(path.join(packageRoot, 'package.json'));
        const workspace = readWorkspace(workspaceRoot);

        function check(node) {
            if (node?.type !== 'Literal' || typeof node.value !== 'string') return;
            const source = node.value;
            if (/^\.{1,2}(\/|$)/.test(source) || path.isAbsolute(source)) {
                const target = path.resolve(path.dirname(context.filename), source);
                const relative = path.relative(packageRoot, target);
                if (relative === '..' || relative.startsWith(`..${path.sep}`)) {
                    context.report({ node, messageId: 'outside', data: { source } });
                }
                return;
            }
            const name = source.split('/', source.startsWith('@') ? 2 : 1).join('/');
            const target = workspace.get(name);
            if (!target) return;
            if (name !== own.name && target.kind === 'app') {
                context.report({ node, messageId: 'app', data: { name } });
            } else if (name !== own.name && !declares(own, name)) {
                context.report({ node, messageId: 'undeclared', data: { name, owner: own.name } });
            } else if (!isExported(target.manifest, `.${source.slice(name.length)}`)) {
                context.report({ node, messageId: 'hidden', data: { source, name } });
            }
        }

        return {
            ImportDeclaration: (node) => check(node.source),
            ExportNamedDeclaration: (node) => check(node.source),
            ExportAllDeclaration: (node) => check(node.source),
            ImportExpression: (node) => check(node.source),
            TSImportType: (node) => check(node.source ?? node.argument?.literal),
            TSExternalModuleReference: (node) => check(node.expression),
            'CallExpression[callee.name="require"]': (node) => check(node.arguments[0]),
        };
    },
};
