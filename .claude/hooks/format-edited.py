#!/usr/bin/env python3
"""PostToolUse hook: format the single file Claude just edited with the project's pinned tools.

src/ (Laravel and Vue): its own Prettier for supported frontend and Markdown files, Pint for PHP.
apps/, packages/ and scripts/ (pnpm workspace): the root Prettier, which skips file types it does not know.
Never blocks: it always exits 0. Failures and missing tools are reported to Claude as
additionalContext so the file can be formatted manually before verification.
"""
import json
import pathlib
import subprocess
import sys

PRETTIER = {'.vue', '.ts', '.tsx', '.js', '.mjs', '.cjs', '.css', '.json', '.md'}
SKIP_PARTS = {'node_modules', 'vendor', 'public', 'storage', 'bootstrap', 'test-results', 'playwright-report'}

WORKSPACE_FOLDERS = {'apps', 'packages', 'scripts'}
WORKSPACE_SKIP_PARTS = {
    'node_modules', 'dist', 'out', '.next', '.turbo', 'coverage', 'test-results', 'playwright-report', 'blob-report',
}


def report(message: str) -> None:
    """Tell Claude (and the transcript) without blocking the tool call."""
    text = f'format hook: {message} Format this file manually before running verify-change.'
    print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PostToolUse', 'additionalContext': text}}))


def run(command: list, cwd: pathlib.Path, relative: pathlib.Path) -> None:
    try:
        result = subprocess.run(command, cwd=cwd, capture_output=True, text=True, timeout=60)
        if result.returncode != 0:
            lines = (result.stderr or result.stdout).splitlines()
            detail = '\n'.join(line for line in lines if not line.startswith('npm notice')).strip()[:500]
            report(f'{" ".join(command[:3])} failed for {relative} (exit {result.returncode}): {detail}')
    except Exception as error:
        report(f'could not format {relative}: {error}.')


def format_workspace_file(root: pathlib.Path, relative: pathlib.Path) -> None:
    if WORKSPACE_SKIP_PARTS & set(relative.parts) or relative.name == 'pnpm-lock.yaml':
        return
    # Called directly: npx refuses to run at the workspace root with another Node version than the pinned one.
    prettier = root / 'node_modules/.bin/prettier'
    if not prettier.is_file():
        return report(f'{prettier} is missing (run pnpm install --frozen-lockfile in this checkout); {relative} was not formatted.')
    # Prettier also skips what the root .gitignore and .prettierignore exclude, as pnpm format does.
    run([str(prettier), '--write', '--ignore-unknown', '--log-level', 'warn', str(relative)], root, relative)


def main() -> None:
    try:
        path = pathlib.Path(json.load(sys.stdin)['tool_input']['file_path']).resolve()
    except Exception:
        return
    if not path.is_file():
        return
    # The nearest workspace root decides first, because packages such as packages/ui have a src folder too.
    root = next((p for p in path.parents if (p / 'pnpm-workspace.yaml').is_file()), None)
    if root and path.relative_to(root).parts[0] in WORKSPACE_FOLDERS:
        return format_workspace_file(root, path.relative_to(root))
    # The app root is the nearest ancestor named src that has package.json (works in worktrees too).
    app = next((p for p in path.parents if p.name == 'src' and (p / 'package.json').is_file()), None)
    if app is None:
        return
    relative = path.relative_to(app)
    if SKIP_PARTS & set(relative.parts) or path.name == 'package-lock.json':
        return
    if path.name.endswith('.blade.php'):
        return
    if path.suffix == '.php':
        if not (app / 'vendor/bin/pint').is_file():
            return report(f'{app}/vendor/bin/pint is missing (run composer install in this checkout); {relative} was not formatted.')
        command = [str(app / 'vendor/bin/pint'), '--quiet', str(relative)]
    elif path.suffix in PRETTIER:
        if not (app / 'node_modules/.bin/prettier').is_file():
            return report(f'{app}/node_modules/.bin/prettier is missing (run npm ci in this checkout); {relative} was not formatted.')
        command = ['npx', '--no-install', 'prettier', '--write', '--log-level', 'warn', str(relative)]
    else:
        return
    run(command, app, relative)


if __name__ == '__main__':
    main()
