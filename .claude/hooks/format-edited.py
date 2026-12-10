#!/usr/bin/env python3
"""PostToolUse hook: format the single file Claude just edited with the project's pinned tools.

Prettier handles supported frontend and Markdown files under src/; Pint handles PHP under src/.
Never blocks: any failure is reported on stderr and the hook exits 0.
"""
import json
import pathlib
import subprocess
import sys

PRETTIER = {'.vue', '.ts', '.tsx', '.js', '.mjs', '.cjs', '.css', '.json', '.md'}
SKIP_PARTS = {'node_modules', 'vendor', 'public', 'storage', 'bootstrap', 'test-results', 'playwright-report'}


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
        command = [str(app / 'vendor/bin/pint'), '--quiet', str(relative)]
        if not (app / 'vendor/bin/pint').is_file():
            return
    elif path.suffix in PRETTIER:
        command = ['npx', '--no-install', 'prettier', '--write', '--log-level', 'warn', str(relative)]
    else:
        return
    try:
        result = subprocess.run(command, cwd=app, capture_output=True, text=True, timeout=60)
        if result.returncode != 0:
            print(f'format hook: {" ".join(command[:3])} failed for {relative}: {result.stderr.strip()[:500]}', file=sys.stderr)
    except Exception as error:
        print(f'format hook: {error}', file=sys.stderr)


if __name__ == '__main__':
    main()
