#!/usr/bin/env python3
"""Run a command against a real Laravel with PostgreSQL and synthetic accounts, and remove everything afterwards.

    python3 apps/prm/live/run.py node apps/prm/live/journeys.mjs

Works on a copy of the committed src/ with a generated configuration, in the Compose project weavdash-54. The command
gets the address of the server in PRM_API_TARGET and the accounts as JSON in PRM_LIVE. Build apps/prm first.
Accounts and Compose helpers come from src/scripts/check-api-surface.py.
"""
import base64
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile

REPOSITORY = Path(__file__).resolve().parents[3]
PROJECT, PORT = 'weavdash-54', 8054
ROLES = ['owner', 'admin', 'manager', 'member', 'viewer']


def copy(folder):
    archive = subprocess.run(['git', 'archive', 'HEAD', 'compose.yaml', 'compose.api-check.yaml', 'src'], cwd=REPOSITORY, check=True, capture_output=True).stdout
    subprocess.run(['tar', '-xf', '-', '-C', str(folder)], input=archive, check=True)
    # As in the job `contracts` of .github/workflows/backend.yml.
    config = (folder / 'src/.env.example').read_text()
    for key in ('DB_PASSWORD', 'MIGRATION_DB_PASSWORD', 'POSTGRES_PASSWORD'):
        config = re.sub(rf'^{key}=$', f'{key}={secrets.token_hex(24)}', config, flags=re.MULTILINE)
    config = config.replace('APP_KEY=\n', f'APP_KEY=base64:{base64.b64encode(secrets.token_bytes(32)).decode()}\n')
    (folder / 'src/.env').write_text(config)


def helpers(folder):
    spec = importlib.util.spec_from_file_location('surface', folder / 'src/scripts/check-api-surface.py')
    surface = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(surface)
    surface.PORT, surface.ENVIRONMENT = PORT, {**os.environ, 'API_CHECK_PORT': str(PORT)}
    surface.COMPOSE = ['docker', 'compose', '--env-file', 'src/.env', '-p', PROJECT, '-f', 'compose.yaml', '-f', 'compose.api-check.yaml']
    return surface


def accounts(s):
    s.DB, s.USERS, s.ORGS = s.Sql(), {}, {}
    s.SEALED = s.php(f"echo json_encode(['password' => Illuminate\\Support\\Facades\\Hash::make('{s.PASSWORD}'), 'totp' => encrypt('{s.TOTP}')]);")
    # An owner needs an authenticator. A member may have one too.
    for name in [*ROLES, 'guarded', 'new-owner', 'solo', 'brand', 'unverified', 'suspended']:
        s.person(name, verified=name != 'unverified', enrolled=name in ('owner', 'guarded', 'brand'))
    others = {name: name for name in ROLES[1:]}
    s.workspace('First', 'owner', **others, solo='member', guarded='member')
    s.workspace('Second', 'owner', **others)
    s.workspace('Paused', 'owner', admin='admin')
    s.workspace('Unowned', 'new-owner')
    s.workspace('Shop', 'brand', kind='brand')
    s.DB(f"INSERT INTO platform_suspensions(subject,org_id,reason,suspended_by) VALUES('workspace','{s.ORGS['Paused']}','Synthetic',{s.USERS['owner']})")
    s.DB(f"INSERT INTO platform_suspensions(subject,user_id,reason,suspended_by) VALUES('account',{s.USERS['suspended']},'Synthetic',{s.USERS['owner']})")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    with tempfile.TemporaryDirectory(prefix='weavdash-54-') as directory:
        folder = Path(directory)
        copy(folder)
        s = helpers(folder)
        if s.compose('ps', '-aq').strip():
            sys.exit(f'The project {PROJECT} is in use.')
        try:
            s.compose('build', 'app', 'migrate')
            s.compose('up', '-d', '--wait', 'postgres', 'redis')
            s.compose('run', '--rm', '-T', '--no-deps', 'migrate')
            s.compose('run', '--rm', '-T', '--no-deps', 'migrate', 'php', 'scripts/grant-runtime.php')
            s.compose('up', '-d', '--wait', '--no-deps', 'app')
            accounts(s)
            live = {'users': s.USERS, 'orgs': s.ORGS, 'run': s.RUN, 'password': s.PASSWORD, 'totp': s.TOTP, 'compose': s.COMPOSE, 'folder': directory}
            print('Server ready', flush=True)
            result = subprocess.run(sys.argv[1:], env={**s.ENVIRONMENT, 'PRM_API_TARGET': f'http://localhost:{PORT}', 'PRM_LIVE': json.dumps(live)})
        finally:
            s.compose('down', '--volumes', '--remove-orphans', '--rmi', 'local', fail=False)
    return result.returncode


if __name__ == '__main__':
    sys.exit(main())
