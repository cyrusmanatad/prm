// Fails when a Markdown file links to a file, folder or heading that is not in the repository. Websites are not
// checked. Only exact, reviewed exceptions are accepted, and an exception that is no longer needed also fails.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const MARKDOWN = /\.(?:md|markdown)$/i;
const FENCE = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*(`{3,}|~{3,})(.*)$/;
// Code in a line or paragraph, a comment, or an escaped character that could otherwise start a link or code.
const INLINE =
    /(?<!`)(`+)(?!`)(?:(?!\n[ \t]*(?:\n|[-*+] |\d+[.)] |[#|>]))[\s\S])*?(?<!`)\1(?!`)|<!--[\s\S]*?-->|\\[[\]`!<]/g;
const DESTINATION =
    /\(\s*(?:<([^<>\n]*)>|((?:[^\s()\\]|\\.|\((?:[^\s()\\]|\\.)*\))*))(?:\s+(?:"[^"]*"|'[^']*'|\([^()]*\)))?\s*\)/y;
const DEFINITION = /^[ \t>]*\[[^\]^][^\]]*\]:[ \t]*(?:<([^<>\n]*)>|(\S+))/gm;
const HTML_LINK = /<(?:a|img|source)\s(?:[^>]*?\s)?(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const EXCEPTION_FIELDS = ['reason', 'source', 'target'];

const blank = (text) => text.replace(/[^\n]/g, ' ');

/** Replaces fenced code with blank lines, so that line numbers stay the same. */
function withoutFences(text) {
    let fence = null;
    return text
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => {
            const [, marks, rest] = FENCE.exec(line) ?? [];
            if (fence) {
                if (marks?.[0] === fence[0] && marks.length >= fence.length && !rest.trim()) fence = null;
                return '';
            }
            if (!marks || (marks[0] === '`' && rest.includes('`'))) return line;
            fence = marks;
            return '';
        })
        .join('\n');
}

/** Returns each link target as written, with its line. */
export function linksOf(markdown) {
    const text = withoutFences(markdown).replace(INLINE, blank);
    const links = [];
    const add = (target, index) =>
        links.push({
            target: target.replace(/\\([!-/:-@[-`{-~])/g, '$1'),
            line: text.slice(0, index).split('\n').length,
        });

    let open = [];
    for (let index = 0; index < text.length; index++) {
        if (text[index] === '[') open.push(index);
        else if (text[index] === '\n' && /^\n[ \t]*\n/.test(text.slice(index, index + 200))) open = [];
        else if (text[index] === ']' && open.length) {
            const start = open.pop();
            DESTINATION.lastIndex = index + 1;
            const match = DESTINATION.exec(text);
            if (match) add(match[1] ?? match[2], start);
        }
    }
    for (const pattern of [DEFINITION, HTML_LINK]) {
        for (const match of text.matchAll(pattern)) add(match[1] ?? match[2], match.index);
    }
    return links;
}

/** The text of a heading as GitHub shows it: code stays, while tags, link targets and emphasis go. */
function headingText(heading) {
    return heading
        .split(/(`+[^`]*`+)/)
        .map((part, index) =>
            index % 2
                ? part
                : part
                      .replace(/<[^>]+>/g, '')
                      .replace(/!?\[([^\]]*)\](?:\([^)]*\)|\[[^\]]*\])/g, '$1')
                      .replace(/(?<![\p{L}\p{N}_])_(.+?)_(?![\p{L}\p{N}_])/gu, '$1'),
        )
        .join('');
}

/** Returns the heading anchors that GitHub generates, and explicit ones such as <a id="x">. */
export function anchorsOf(markdown) {
    const text = withoutFences(markdown)
        .replace(/^---\n[\s\S]*?\n---(?=\n|$)/, blank)
        .replace(/<!--[\s\S]*?-->/g, blank);
    const lines = text.split('\n');
    const anchors = new Set();
    lines.forEach((line, index) => {
        let heading = /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(line)?.[1];
        if (!heading && /^ {0,3}(?:=+|-+)[ \t]*$/.test(lines[index + 1] ?? '') && /^ {0,3}[^\s#>|*+-]/.test(line)) {
            heading = line.trim();
        }
        if (!heading) return;
        const slug = headingText(heading)
            .toLowerCase()
            .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
            .replaceAll(' ', '-');
        let anchor = slug;
        for (let count = 1; anchors.has(anchor); count++) anchor = `${slug}-${count}`;
        anchors.add(anchor);
    });
    for (const [, id] of text.replace(INLINE, blank).matchAll(/<[a-z][^>]*?\s(?:id|name)\s*=\s*["']([^"']+)["']/gi)) {
        anchors.add(id);
    }
    return anchors;
}

function exceptionProblem(exception) {
    if (exception === null || typeof exception !== 'object') return 'not an object';
    if (Object.keys(exception).sort().join() !== EXCEPTION_FIELDS.join()) {
        return `needs exactly these fields: ${EXCEPTION_FIELDS.join(', ')}`;
    }
    if (EXCEPTION_FIELDS.some((field) => typeof exception[field] !== 'string' || !exception[field].trim())) {
        return 'every field, also the reason, needs text';
    }
    if (/[*?[\]{}]/.test(exception.source + exception.target)) return 'wildcards are not allowed';
    if (!MARKDOWN.test(exception.source)) return 'the source must be one Markdown file';
    if (exception.target.endsWith('/')) return 'the target must be one file, not a folder';
    return null;
}

/** `paths` holds every file in the repository, and `contents` maps each Markdown file to its text. */
export function checkLinks(paths, contents, exceptions) {
    if (!Array.isArray(exceptions)) return ['The exceptions must be a list.'];
    const folders = new Set(['.']);
    for (const path of paths) {
        for (let folder = posix.dirname(path); folder !== '.'; folder = posix.dirname(folder)) folders.add(folder);
    }
    const anchors = new Map();
    const hasAnchor = (file, anchor) => {
        if (!anchors.has(file)) anchors.set(file, anchorsOf(contents.get(file)));
        return anchors.get(file).has(anchor);
    };

    /** Returns why a link is broken, or null. */
    function broken(source, target) {
        if (/^file:/i.test(target)) return 'points to a file on one computer';
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) return null;
        let path, anchor;
        try {
            const [, rawPath, rawAnchor] = /^([^?#]*)(?:\?[^#]*)?(?:#(.*))?$/s.exec(target);
            [path, anchor] = [decodeURIComponent(rawPath), decodeURIComponent(rawAnchor ?? '')];
        } catch {
            return 'has an invalid encoding';
        }
        if (!path && !anchor) return 'is empty';
        const resolved = path
            ? posix.normalize(path.startsWith('/') ? `.${path}` : posix.join(posix.dirname(source), path))
            : source;
        const file = resolved.length > 1 ? resolved.replace(/\/$/, '') : resolved;
        if (!paths.has(resolved) && !folders.has(file)) return 'does not exist in the repository';
        // Headings exist only in Markdown. Anchors into other files, such as line numbers, are not checked.
        if (anchor && contents.has(resolved) && !hasAnchor(resolved, anchor)) return 'has no such heading';
        return null;
    }

    const problems = [];
    const accepted = new Map();
    exceptions.forEach((exception, index) => {
        const problem = exceptionProblem(exception);
        const key = problem ? null : JSON.stringify([exception.source, exception.target]);
        if (problem) problems.push(`exception ${index + 1}: ${problem}.`);
        else if (accepted.has(key)) problems.push(`exception ${index + 1}: duplicate.`);
        else accepted.set(key, false);
    });
    for (const [source, text] of contents) {
        for (const { target, line } of linksOf(text)) {
            const reason = broken(source, target);
            if (!reason) continue;
            const key = JSON.stringify([source, target]);
            if (accepted.has(key)) accepted.set(key, true);
            else problems.push(`${source}:${line}: "${target}" ${reason}.`);
        }
    }
    for (const [key, used] of accepted) {
        if (!used) problems.push(`${JSON.parse(key).join(' -> ')}: obsolete exception. Remove it.`);
    }
    return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const root = fileURLToPath(new URL('../', import.meta.url));
    const list = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
    });
    const stats = new Map();
    for (const file of list.split('\0').filter(Boolean)) {
        const stat = lstatSync(root + file, { throwIfNoEntry: false });
        if (stat) stats.set(file, stat);
    }
    const markdown = [...stats].filter(([file, stat]) => MARKDOWN.test(file) && stat.isFile()).map(([file]) => file);
    const contents = new Map(markdown.map((file) => [file, readFileSync(root + file, 'utf8')]));
    const exceptions = JSON.parse(readFileSync(new URL('link-exceptions.json', import.meta.url), 'utf8'));
    const problems = checkLinks(new Set(stats.keys()), contents, exceptions);
    if (!markdown.length) problems.push('No Markdown file was found.');
    const links = [...contents.values()].reduce((sum, text) => sum + linksOf(text).length, 0);
    console.log(
        problems.length
            ? `Link check failed:\n- ${problems.join('\n- ')}`
            : `Link check passed: ${markdown.length} files, ${links} links, ${exceptions.length} exceptions.`,
    );
    process.exitCode = problems.length ? 1 : 0;
}
