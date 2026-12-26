#!/usr/bin/env python3
"""Verify a fresh source/configuration/database setup without local dependencies.

Requires Docker Compose, Python 3, Node 24/npm, and Chromium and WebKit system libraries.
Creates and removes only a new, explicitly named synthetic Compose project.
Build caches may be reused; host vendor/node_modules and local .env are excluded.

Without --part it runs everything. CI runs the parts in parallel: `suites` has the PHP and Vue suites, and
`<browser project>-1` and `-2` each have half of the browser suite. Half 2 also has the owner MFA journey.
"""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import secrets
import signal
import shutil
import subprocess
import tempfile
import time

import sys

sys.dont_write_bytecode = True  # Keep untracked __pycache__ out of the listing this script copies.
from source_links import reviewed_symlink  # noqa: E402


PARTS = ['suites', *(f'{project}-{half}' for project in ['desktop', 'mobile', 'webkit-desktop', 'webkit-mobile'] for half in [1, 2])]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project', required=True)
    parser.add_argument('--part', choices=PARTS)
    parser.add_argument('--port', type=int, default=8001)
    parser.add_argument('--verify-portal-rollback', action='store_true', help='Exercise M3A rollback/reapply with retained synthetic creator records')
    args = parser.parse_args()
    if not re.fullmatch(r'weavdash-m1-clean-[a-z0-9-]+', args.project) or not 1024 <= args.port <= 65535:
        parser.error('Use a new weavdash-m1-clean-* project and a port between 1024 and 65535.')
    suites = args.part in [None, 'suites']
    browser, _, half = (args.part or '').rpartition('-')  # Both are empty without --part.
    root = Path(__file__).resolve().parents[2]
    logs = Path(tempfile.mkdtemp(prefix=args.project+'-evidence-'))
    logs.chmod(0o755)  # Synthetic evidence remains readable when run in the test container.
    for resource in ['ps -a', 'volume ls', 'network ls']:
        command = ['docker', *resource.split(), '-q', '--filter', 'label=com.docker.compose.project='+args.project]
        if subprocess.run(command, check=True, capture_output=True, text=True).stdout.strip():
            raise RuntimeError('Refusing to reuse existing project resources.')
    started = time.monotonic()
    phases = []
    with tempfile.TemporaryDirectory(prefix=args.project+'-source-') as directory:
        source = Path(directory)
        files = subprocess.run(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '-z'],
                               cwd=root, check=True, capture_output=True).stdout
        paths = {Path(os.fsdecode(raw)) for raw in set(files.split(b'\0')) - {b''}}
        for relative in paths:
            original = root / relative
            # In-checkout links (agent skill folders) are not needed to build or run the application.
            if reviewed_symlink(root, relative, paths):
                continue
            if original.is_file():
                target = source / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(original, target)
        assert not (source / 'src/vendor').exists()
        assert not (source / 'src/node_modules').exists()
        assert not (source / 'src/.env').exists()
        config = (source / 'src/.env.example').read_text()
        values = {key: secrets.token_hex(24) for key in ['DB_PASSWORD', 'MIGRATION_DB_PASSWORD', 'POSTGRES_PASSWORD']}
        values['APP_KEY'] = 'base64:'+base64.b64encode(secrets.token_bytes(32)).decode()
        # Partner setup encrypts payout details with its own key (D45); without it the payout journey cannot run.
        values['PARTNER_SETUP_KEY'] = 'base64:'+base64.b64encode(secrets.token_bytes(32)).decode()
        values['APP_DEBUG'] = 'false'
        for key, value in values.items():
            config, count = re.subn(r'^'+key+r'=.*$', key+'='+value, config, flags=re.MULTILINE)
            if count != 1:
                raise RuntimeError(f'Expected exactly one {key} configuration entry.')
        environment_file = source / 'src/.env'
        environment_file.write_text(config)
        environment_file.chmod(0o600)
        # Shell variables otherwise override --env-file and could reuse host credentials.
        application_keys = set(re.findall(r'^([A-Z][A-Z0-9_]*)=', config, re.MULTILINE))
        clean_environment = {key: value for key, value in os.environ.items() if key not in application_keys}
        (source / 'compose.clean.yaml').write_text(
            'services:\n  app:\n    ports: !override\n'
            f'      - "127.0.0.1:{args.port}:8000"\n'
            f'    environment:\n      APP_URL: http://localhost:{args.port}\n'
            '  postgres:\n    ports: !reset []\n')
        compose = ['docker', 'compose', '--env-file', 'src/.env', '-p', args.project,
                   '-f', 'compose.yaml', '-f', 'compose.clean.yaml']

        def phase(name, command, *, cwd=None, timeout=600, input_file=None, env=None):
            print(f'Clean setup: {name}', flush=True)
            with (logs / (name+'.log')).open('w') as output:
                with open(input_file, 'rb') if input_file else open(os.devnull, 'rb') as stdin:
                    process = subprocess.Popen(command, cwd=cwd or source,
                                               env=env if env is not None else clean_environment,
                                               stdin=stdin, stdout=output, stderr=subprocess.STDOUT,
                                               start_new_session=True)
                    try:
                        returncode = process.wait(timeout=timeout)
                    except subprocess.TimeoutExpired:
                        # npm and Playwright children must stop before stack teardown.
                        os.killpg(process.pid, signal.SIGTERM)
                        try:
                            process.wait(timeout=10)
                        except subprocess.TimeoutExpired:
                            os.killpg(process.pid, signal.SIGKILL)
                            process.wait(timeout=10)
                        raise

            if returncode:
                raise RuntimeError(f'{name} failed; inspect {logs / (name+".log")}')
            phases.append(name)

        try:
            phase('build', compose+['build', '--pull', 'app', 'migrate', 'acceptance', 'worker', 'scheduler'], timeout=900)
            phase('dependencies', compose+['up', '-d', '--wait', 'postgres', 'redis', 'clamav'])
            phase('migrate', compose+['run', '--rm', '-T', 'migrate'])
            phase('grants', compose+['run', '--rm', '-T', 'migrate', 'php', 'scripts/grant-runtime.php'])
            if args.verify_portal_rollback:
                psql = compose+['exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'weavdash', '-v', 'ON_ERROR_STOP=1']
                phase('portal-migration-seed', psql, input_file=source / 'src/tests/Fixtures/portal-migration-seed.sql')
                phase('portal-rollback', compose+['run', '--rm', '-T', 'migrate', 'php', 'artisan', 'migrate:rollback', '--step=2', '--force'])
                phase('portal-reapply', compose+['run', '--rm', '-T', 'migrate'])
                phase('portal-regrant', compose+['run', '--rm', '-T', 'migrate', 'php', 'scripts/grant-runtime.php'])
                phase('portal-migration-check', psql, input_file=source / 'src/tests/Fixtures/portal-migration-check.sql')

            if suites:
                for name in ['rls-fixtures', 'rls']:
                    phase(name, compose+['exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'weavdash', '-v', 'ON_ERROR_STOP=1'],
                          input_file=source / f'src/tests/Integration/{name}.sql')
                phase('identity', compose+['run', '--rm', '-T', 'app', 'php', 'artisan', 'test', '--compact'])
                phase('integration', compose+['run', '--rm', '-T', 'app', 'vendor/bin/phpunit', '-c', 'phpunit.pgsql.xml'])
                phase('acceptance', compose+['run', '--rm', '-T', 'acceptance'], timeout=600)
            phase('app', compose+['up', '-d', '--wait', 'app'])
            phase('npm-ci', ['npm', 'ci', '--ignore-scripts', '--no-fund'], cwd=source / 'src')
            if suites:
                phase('frontend-types', ['npm', 'run', 'typecheck'], cwd=source / 'src')
                phase('frontend-tests', ['npm', 'test'], cwd=source / 'src')
                phase('frontend-build', ['npm', 'run', 'build'], cwd=source / 'src')
            if args.part != 'suites':
                engines = ['webkit' if browser.startswith('webkit') else 'chromium'] if browser else ['chromium', 'webkit']
                phase('browsers', ['npx', 'playwright', 'install', *engines], cwd=source / 'src')
                browser_env = {**clean_environment, 'COMPOSE_PROJECT_NAME': args.project,
                               'COMPOSE_FILE': str(source / 'compose.yaml')+os.pathsep+str(source / 'compose.clean.yaml'),
                               'PLAYWRIGHT_BASE_URL': f'http://localhost:{args.port}',
                               'PLAYWRIGHT_OUTPUT_DIR': str(logs / 'browser-results')}
                project = [f'--project={browser}'] if browser else []
                shard = [f'--shard={half}/2'] if half else []
                phase('browser', ['npx', 'playwright', 'test', *project, *shard], cwd=source / 'src', env=browser_env,
                      timeout=900 if browser else 3600)
                if half != '1':
                    # The suite above runs with workspace-owner MFA off (.env.example). Restart the application with it enforced
                    # and run the MFA journey, which must not skip here. Shell variables take precedence over --env-file for Compose.
                    enforced = {**clean_environment, 'OWNER_MFA_ENFORCED': 'true'}
                    phase('mfa-app', compose+['up', '-d', '--wait', '--force-recreate', 'app'], env=enforced)
                    phase('mfa-browser', ['npx', 'playwright', 'test', 'tests/Browser/owner-mfa.spec.ts', *project], cwd=source / 'src',
                          env={**browser_env, 'REQUIRE_OWNER_MFA': '1', 'PLAYWRIGHT_OUTPUT_DIR': str(logs / 'mfa-browser-results')}, timeout=900)
        finally:
            browser_results = source / 'src/test-results'
            if browser_results.exists():
                shutil.copytree(browser_results, logs / 'browser', dirs_exist_ok=True)
            phase('cleanup', compose+['down', '--volumes'], timeout=90)
    summary = {'project': args.project, 'part': args.part, 'phases': phases, 'elapsed_seconds': round(time.monotonic()-started),
               'host_dependencies_copied': False, 'reused_local_credentials': False,
               'build_cache_may_be_reused': True,
               'remote_ci_executed': os.environ.get('GITHUB_ACTIONS') == 'true'}
    (logs / 'summary.json').write_text(json.dumps(summary, indent=2)+'\n')
    print(f'Clean setup passed. Evidence: {logs}', flush=True)


if __name__ == '__main__':
    main()
