#!/usr/bin/env python3
"""Record the contracts of /api/app again and compare them with contracts/fixtures. Fails on any difference.

Starts a new Compose project of its own with an empty database, runs ContractRecorderTest under the runtime role and
removes the project. Needs Docker Compose and src/.env with disposable values. After an intended change of the backend,
run it with --write and commit the result. Fixtures are never edited by hand.

scripts/check-contracts.mjs compares the fixtures with the client schemas and the manifest.
"""
import argparse
import difflib
import fcntl
import io
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / 'contracts/fixtures'
RECORD = ('CONTRACTS_OUTPUT=/tmp/contracts vendor/bin/phpunit -c phpunit.acceptance.xml --colors=never '
          '--filter ContractRecorderTest >&2 && tar -C /tmp/contracts -cf - .')


def record(project):
    """Returns the text of every fixture by its path below contracts/fixtures."""
    command = ['docker', 'compose', '--env-file', 'src/.env', '-p', project, '-f', 'compose.yaml', '-f', 'compose.api-check.yaml']

    def compose(*args):
        result = subprocess.run([*command, *args], cwd=ROOT, stdin=subprocess.DEVNULL, capture_output=True)
        if result.returncode:
            output = (result.stdout[-1500:] if args[0] != 'run' or 'acceptance' not in args else b'') + result.stderr[-4000:]
            raise SystemExit(f'docker compose {" ".join(args[:5])} failed:\n{output.decode(errors="replace")}')
        return result.stdout

    try:
        compose('build', 'migrate', 'acceptance')
        # Nothing is uploaded here, so the scanner is not started.
        compose('up', '-d', '--wait', 'postgres', 'redis')
        compose('run', '--rm', '-T', '--no-deps', 'migrate')
        compose('run', '--rm', '-T', '--no-deps', 'migrate', 'php', 'scripts/grant-runtime.php')
        archive = compose('run', '--rm', '-T', '--no-deps', 'acceptance', 'sh', '-c', RECORD)
    finally:
        subprocess.run([*command, 'down', '--volumes', '--remove-orphans'], cwd=ROOT, capture_output=True)
    with tarfile.open(fileobj=io.BytesIO(archive)) as files:
        return {member.name.removeprefix('./'): files.extractfile(member).read().decode() for member in files if member.isfile()}


def write(folder, fixtures):
    if folder.exists():
        shutil.rmtree(folder)
    for name, text in fixtures.items():
        (folder / name).parent.mkdir(parents=True, exist_ok=True)
        (folder / name).write_text(text)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--project', default='weavdash-contracts', help='Name of the new Compose project')
    parser.add_argument('--write', action='store_true', help='Replace contracts/fixtures by the new recording')
    parser.add_argument('--output', type=Path, help='Also write the new recording to this new folder')
    args = parser.parse_args()
    if not re.fullmatch(r'weavdash-[a-z0-9-]+', args.project):
        parser.error('Use a weavdash-* project name.')
    if args.output and args.output.exists():
        parser.error('The output folder exists already.')
    # Held until the end, so that a second run cannot take the same project and remove it.
    lock = open(Path(tempfile.gettempdir()) / f'{args.project}.lock', 'w')
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        raise SystemExit(f'The project {args.project} is in use by another run. Choose another name.') from None
    for resource in ('ps -a', 'volume ls'):
        if subprocess.run(['docker', *resource.split(), '-q', '--filter', f'label=com.docker.compose.project={args.project}'], check=True, capture_output=True, text=True).stdout.strip():
            raise SystemExit(f'Refusing to reuse the project {args.project}. Remove it first or choose another name.')

    recorded = record(args.project)
    if not recorded:
        raise SystemExit('Nothing was recorded.')
    committed = {str(path.relative_to(FIXTURES)): path.read_text() for path in FIXTURES.rglob('*') if path.is_file()}
    if args.output:
        write(args.output, recorded)
    if args.write:
        write(FIXTURES, recorded)
    changed = sorted(name for name in recorded.keys() | committed.keys() if recorded.get(name) != committed.get(name))
    for name in changed[:20]:
        before, after = committed.get(name), recorded.get(name)
        if before is None or after is None:
            print(f'{name}: {"not committed" if before is None else "no longer recorded"}')
        else:
            print('\n'.join(difflib.unified_diff(before.splitlines(), after.splitlines(), f'committed/{name}', f'recorded/{name}', lineterm='', n=2)))
    if len(changed) > 20:
        print(f'... and {len(changed) - 20} more.')
    print(f'Contracts: {len(recorded)} recorded, {len(changed)} differ from the committed ones{" and were written" if args.write and changed else ""}.')
    if changed and not args.write:
        print('If the change is intended, run: python3 src/scripts/check-contracts.py --write')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
