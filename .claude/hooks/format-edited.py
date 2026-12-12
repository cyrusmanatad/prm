#!/usr/bin/env python3
"""PostToolUse hook: format the single file Claude just edited with the project's pinned tools.

Prettier handles supported frontend and Markdown files under src/; Pint handles PHP under src/.
Never blocks: it always exits 0. Failures and missing tools are reported to Claude as
additionalContext so the file can be formatted manually before verification.
"""
import json
import pathlib
import subprocess
import sys

PRETTIER = {'.vue', '.ts', '.tsx', '.js', '.mjs', '.cjs', '.css', '.json', '.md'}
SKIP_PARTS = {'node_modules', 'vendor', 'public', 'storage', 'bootstrap', 'test-results', 'playwright-report'}


def report(message: str) -> None:
    """Tell Claude (and the transcript) without blocking the tool call."""
    text = f'format hook: {message} Format this file manually before running verify-change.'
    print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PostToolUse', 'additionalContext': text}}))


def main() -> None:
    try:
        path = pathlib.Path(json.load(sys.stdin)['tool_input']['file_path']).resolve()
    except Exception:
        return
    if not path.is_file():
        return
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
    try:
        result = subprocess.run(command, cwd=app, capture_output=True, text=True, timeout=60)
        if result.returncode != 0:
            lines = (result.stderr or result.stdout).splitlines()
            detail = '\n'.join(line for line in lines if not line.startswith('npm notice')).strip()[:500]
            report(f'{" ".join(command[:3])} failed for {relative} (exit {result.returncode}): {detail}')
    except Exception as error:
        report(f'could not format {relative}: {error}.')


if __name__ == '__main__':
    main()
