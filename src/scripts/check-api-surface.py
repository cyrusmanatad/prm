#!/usr/bin/env python3
"""Check the /api/app surface against a running server: same decisions as the web surface, and no workspace mix-ups.

Starts a new Compose project of its own, fills it with synthetic accounts, and removes it again. Needs Docker Compose,
src/.env with disposable values.

The order of events is fixed by PostgreSQL locks that this script holds, so the application needs no test hooks:
  member  the account's membership row: a request stops after its session was read, before it does anything
  write   the workspace's advisory lock: a lead is being written, inside the transaction
  read    the lead table: a read is running
"""
import argparse
import base64
import concurrent.futures as futures
import fcntl
import hashlib
import hmac
import http.client
import json
import os
from pathlib import Path
import random
import re
import secrets
import socket
import struct
import subprocess
import sys
import tempfile
import time
from urllib.parse import unquote
import uuid

ROOT = Path(__file__).resolve().parents[2]
API, PASSWORD, TOTP = '/api/app', 'synthetic-password-123', 'JBSWY3DPEHPK3PXP'
RUN = secrets.token_hex(4)
FAILED, PASSED = [], 0
POOL = futures.ThreadPoolExecutor(40)
LEAD = {'value_minor': '1000', 'currency': 'PHP'}


def check(name, expected, actual):
    global PASSED
    if expected == actual:
        PASSED += 1
    else:
        FAILED.append(name)
        print(f'  FAILED {name}\n    expected {expected}\n    actual   {actual}', flush=True)


def until(condition, message, seconds=20):
    end = time.monotonic() + seconds
    while not condition():
        if time.monotonic() > end:
            raise RuntimeError(message)
        time.sleep(0.03)


def compose(*args, stdin=None, fail=True):
    result = subprocess.run([*COMPOSE, *args], cwd=ROOT, input=stdin, capture_output=True, text=True, env=ENVIRONMENT)
    if result.returncode and fail:
        raise RuntimeError(f'docker compose {" ".join(args[:4])} failed: {result.stderr[-800:]}')
    return result.stdout


class Sql:
    """One open session of the database owner: an independent observer, and the holder of the locks."""

    def __init__(self):
        self.process = subprocess.Popen(
            [*COMPOSE, 'exec', '-T', 'postgres', 'psql', '-qAtX', '-U', 'postgres', '-d', 'weavdash'], cwd=ROOT, env=ENVIRONMENT,
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)

    def __call__(self, sql):
        mark, lines = secrets.token_hex(6), []
        self.process.stdin.write(f'{sql};\n\\echo {mark}\n')
        self.process.stdin.flush()
        while (line := self.process.stdout.readline()) and line.strip() != mark:
            lines.append(line.strip())
        errors = [line for line in lines if 'ERROR' in line or 'FATAL' in line]
        if errors or not line:
            raise RuntimeError(f'{errors or "psql ended"}: {sql[:200]}')
        return lines

    def one(self, sql):
        return self(sql)[0]


class Hold:
    """Stops requests at a chosen point until released."""

    def __init__(self, kind, org=None, user=None):
        locks = {'member': f"SELECT 1 FROM memberships WHERE org_id='{org}' AND user_id={user} FOR UPDATE",
                 'write': f"SELECT pg_advisory_xact_lock(hashtextextended('pilot:{org}',0))",
                 'read': 'LOCK TABLE pipeline_entries IN ACCESS EXCLUSIVE MODE',
                 'owners': 'LOCK TABLE memberships IN ACCESS EXCLUSIVE MODE'}
        LOCKS(f'BEGIN; {locks[kind]}')

    def wait(self, count=1):
        until(lambda: int(DB.one("SELECT count(*) FROM pg_stat_activity WHERE usename='weavdash_app' AND wait_event_type='Lock'")) >= count,
              'No request reached the lock.')

    def release(self):
        LOCKS('COMMIT')


class Reply:
    def __init__(self, response):
        self.status, self.raw = response.status, response.read()
        self.headers = {key.lower(): value for key, value in response.getheaders()}
        self.cookies = dict(value.split(';')[0].partition('=')[::2] for key, value in response.getheaders() if key.lower() == 'set-cookie')
        try:
            body = json.loads(self.raw)
        except ValueError:
            body = None
        self.json = body if isinstance(body, dict) else {}
        self.code, self.org = self.json.get('code'), self.headers.get('x-workspace-id')


class Client:
    """A browser: all tabs share the cookies, and the last answer to arrive sets them."""

    def __init__(self, cookies=None):
        self.cookies = dict(cookies or {})

    def copy(self):
        return Client(self.cookies)

    def build(self, method, path, body=None, org=None, web=False, headers=None):
        send = {'Accept': 'application/json', 'Host': f'localhost:{PORT}', 'Sec-Fetch-Site': 'same-origin'}
        if org is not None:
            send['X-Workspace-Id'] = org
        if self.cookies:
            send['Cookie'] = '; '.join(f'{key}={value}' for key, value in self.cookies.items())
        if body is not None:
            send['Content-Type'] = 'application/json'
        send.update(headers or {})
        return method, ('' if web else API) + path, None if body is None else json.dumps(body), {k: v for k, v in send.items() if v is not None}

    def send(self, method, path, body=None, keep=True, **options):
        connection = http.client.HTTPConnection('127.0.0.1', PORT, timeout=60)
        connection.request(*self.build(method, path, body, **options))
        reply = Reply(connection.getresponse())
        connection.close()
        if keep:
            self.cookies.update(reply.cookies)
        return reply

    def later(self, *args, **options):
        return POOL.submit(self.send, *args, keep=False, **options)

    def token(self):
        return unquote(self.cookies['XSRF-TOKEN'])


def totp():
    digest = hmac.new(base64.b32decode(TOTP), struct.pack('>Q', int(time.time()) // 30), hashlib.sha1).digest()
    offset = digest[19] & 15
    return f'{(struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF) % 1000000:06d}'


def php(code):
    """Runs PHP inside the application container, with the application started and the runtime database role."""
    start = "<?php require 'vendor/autoload.php'; $app = require 'bootstrap/app.php'; $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); "
    return json.loads(compose('exec', '-T', 'app', 'php', stdin=start + code))


def reset_limits():
    """The check signs in far more often than a person. Its own Redis holds nothing but the counters."""
    compose('exec', '-T', 'redis', 'redis-cli', 'FLUSHALL')


def person(name, verified=True, enrolled=False):
    email = f'{name}-{RUN}@example.test'
    USERS[name] = int(DB.one(
        "INSERT INTO users(name,email,password,email_verified_at,admin_totp_secret,admin_totp_confirmed_at,created_at,updated_at) VALUES "
        f"('{name}','{email}','{SEALED['password']}',{'now()' if verified else 'NULL'},{chr(39) + SEALED['totp'] + chr(39) if enrolled else 'NULL'},{'now()' if enrolled else 'NULL'},now(),now()) RETURNING id"))


def workspace(name, owner, kind='creator', **members):
    ORGS[name], request = str(uuid.uuid4()), uuid.uuid4()
    sql = [f"INSERT INTO organizations(id,name,kind) VALUES('{ORGS[name]}','Workspace {name}','{kind}')"]
    sql += [f"INSERT INTO memberships(org_id,user_id,role) VALUES('{ORGS[name]}',{USERS[user]},'{role}')" for user, role in {owner: 'owner', **members}.items()]
    if kind == 'brand':  # exists only together with its approved request
        sql += [f"INSERT INTO brand_requests(id,source,status,org_id,decided_at) VALUES('{request}','rollout','approved','{ORGS[name]}',now())",
                "INSERT INTO brand_request_events(id,request_id,version,event,operator,reason) "
                f"VALUES('{uuid.uuid4()}','{request}',1,'rollout_approved','synthetic-fixture','Synthetic fixture workspace')"]
    DB(f'BEGIN; {"; ".join(sql)}; COMMIT')


def stored_lead(org, name):
    lead = str(uuid.uuid4())
    DB(f"INSERT INTO pipeline_entries(id,org_id,brand_name,currency) VALUES('{lead}','{ORGS[org]}','{name}','PHP')")
    return lead


def login(name, web=False, check_code=False, select=None):
    client = Client()
    reply = client.send('POST', '/login', {'email': f'{name}-{RUN}@example.test', 'password': PASSWORD}, web=web)
    if reply.status != 200:
        raise RuntimeError(f'{name} could not sign in: {reply.status} {reply.json}')
    if check_code:
        verify(client, name, web=web)
    if select and client.send('POST', '/workspace/select', {'org_id': ORGS[select]}, web=True).status != 200:
        raise RuntimeError(f'{name} could not select {select}.')
    return client


def verify(client, name, web=False):
    DB(f"UPDATE users SET admin_totp_counter=NULL WHERE id={USERS[name]}")  # the same code is used more than once here
    reply = client.send('POST', '/account/authenticator/verify', {'code': totp()}, web=web)
    if reply.status != 200:
        raise RuntimeError(f'{name} failed the authenticator check: {reply.status} {reply.json}')
    return reply


def lead(name):
    """The first letter names the workspace the lead belongs to, so that a misplaced one is seen."""
    return {**LEAD, 'brand_name': name}


def rows(name):
    """Where a lead really is, seen by the observer: {'A': 1}."""
    names = {value: key for key, value in ORGS.items()}
    return {names[org]: int(count) for org, count in (line.split('|') for line in DB(f"SELECT org_id,count(*) FROM pipeline_entries WHERE brand_name='{name}' GROUP BY 1"))}


def where(org):
    return next((key for key, value in ORGS.items() if value == org), org)


# --- Groups -----------------------------------------------------------------------------------------------------------

BLOCKED, WRITER = [403] * 7, [200, 201, 200, 200, 409, 404, 403]
STEPS = ['read', 'create', 'edit', 'move', 'edit an old version', 'edit an unknown lead', 'select a foreign workspace', 'wrong code', 'wrong recovery code', 'sign out']
ACCOUNTS = {
    # name: (what happens after signing in, expected decisions, the next step the API names)
    'guest': (None, [401] * 9 + [200], None),
    'unverified': (None, BLOCKED + [403, 403, 200], 'verify_email'),
    'suspended': ("INSERT INTO platform_suspensions(subject,user_id,reason,suspended_by) VALUES('account',{id},'Synthetic',{id})", [403] + [401] * 8 + [200], None),
    'closing': ("INSERT INTO privacy_closure_requests(id,scope,user_id,requested_by,subject_label,reason,manifest,manifest_hash) "
                "VALUES(gen_random_uuid(),'account',{id},{id},'Synthetic','Synthetic','{{}}',repeat('a',64))", BLOCKED + [422, 422, 200], 'account_closure'),
    'pending': (None, BLOCKED + [422, 422, 200], 'authenticator_check'),
    'owner': (None, WRITER + [422, 422, 200], 'app'),
    'admin': (None, WRITER + [422, 422, 200], 'app'),
    'manager': (None, WRITER + [422, 422, 200], 'app'),
    'member': (None, WRITER + [422, 422, 200], 'app'),
    'viewer': (None, [200] + [403] * 6 + [422, 422, 200], 'app'),
    'revoked': ("UPDATE memberships SET revoked_at=now() WHERE user_id={id}", BLOCKED + [422, 422, 200], 'choose_workspace'),
}


def sample(accounts=ACCOUNTS):
    """The open routes give the same decision on both surfaces, for every kind of account."""
    for name in accounts:
        reset_limits()
        change, expected, step = ACCOUNTS[name]
        clients = {}
        for web in (True, False):
            blocked = name in ('guest', 'unverified', 'pending')
            clients[web] = Client() if name == 'guest' else login(name, web=web, check_code=name == 'owner', select=None if blocked else 'sample')
        if step and name != 'closing' and name != 'revoked':
            check(f'{name}: next step', step, clients[False].send('GET', '/session/context', org=ORGS['sample']).json.get('next'))
        if change:
            DB(change.format(id=USERS[name]))
            if step:
                check(f'{name}: next step', step, clients[False].send('GET', '/session/context', org=ORGS['sample']).json.get('next'))
        for web, client in clients.items():
            entry, unknown, org = stored_lead('sample', 'Sample'), uuid.uuid4(), None if web else ORGS['sample']
            replies = [client.send(method, path, body, org=org, web=web) for method, path, body in (
                ('GET', '/pipeline', None),
                ('POST', '/pipeline', lead('Sample')),
                ('PATCH', f'/pipeline/{entry}', {**lead('Sample'), 'version': 1}),
                ('POST', f'/pipeline/{entry}/stage', {'version': 2, 'stage': 'pitched'}),
                ('PATCH', f'/pipeline/{entry}', {**lead('Sample'), 'version': 1}),
                ('PATCH', f'/pipeline/{unknown}', {**lead('Sample'), 'version': 1}),
                ('POST', '/workspace/select', {'org_id': ORGS['foreign']}),
                ('POST', '/account/authenticator/verify', {'code': '000000'}),
                ('POST', '/account/authenticator/recover', {'recovery_code': 'WRONG-WRONG'}),
                ('POST', '/logout', None))]
            surface = 'web' if web else 'API'
            check(f'{name} on the {surface}', dict(zip(STEPS, expected)), dict(zip(STEPS, [reply.status for reply in replies])))
            if not web:
                check(f'{name}: every refusal has a code', [], [STEPS[i] for i, reply in enumerate(replies) if reply.status >= 400 and not reply.code])
                check(f'{name}: nothing is cached', [], [STEPS[i] for i, reply in enumerate(replies) if 'no-store' not in reply.headers.get('cache-control', '')])


def csrf():
    reset_limits()
    cases = [('cross-site', False, 419), ('cross-site', True, 201), (None, False, 419), (None, True, 201), ('same-site', False, 419), ('same-origin', False, 201)]
    for web in (True, False):
        client = login('alice', web=web, select='A')
        for site, token, expected in cases:
            headers = {'Sec-Fetch-Site': site, 'X-XSRF-TOKEN': client.token() if token else None}
            reply = client.send('POST', '/pipeline', lead('A-csrf'), org=None if web else ORGS['A'], web=web, headers=headers)
            check(f'{"web" if web else "API"}: {site or "no"} site header, {"with" if token else "without"} token', expected, reply.status)
    fresh, body = Client(), {'email': f'alice-{RUN}@example.test', 'password': PASSWORD}
    check('context of a new visitor', 401, fresh.send('GET', '/session/context').status)
    check('first sign-in without token', 419, fresh.send('POST', '/login', body, headers={'Sec-Fetch-Site': None}).status)
    check('first sign-in with the token from the context', 200, fresh.send('POST', '/login', body, headers={'Sec-Fetch-Site': None, 'X-XSRF-TOKEN': fresh.token()}).status)


def limits():
    reset_limits()
    tries = [Client().send('POST', '/login', {'email': f'nobody-{n}-{RUN}@example.test', 'password': 'x'}, web=n % 2 == 0).status for n in range(21)]
    check('both surfaces share the sign-in limit', [422] * 20 + [429], tries)
    check('sign-out is never limited', [200] * 40, [Client().send('POST', '/logout', web=n % 2 == 0).status for n in range(40)])


def links():
    reset_limits()
    client = login('newcomer')
    url = php("echo json_encode(Illuminate\\Support\\Facades\\URL::temporarySignedRoute('verification.verify', now()->addHour(), "
              f"['id' => {USERS['newcomer']}, 'hash' => sha1('newcomer-{RUN}@example.test')]));")
    path = url.split(str(PORT), 1)[1]
    verified = lambda: DB.one(f"SELECT email_verified_at IS NOT NULL FROM users WHERE id={USERS['newcomer']}")
    check('a signed link is refused on the API', [404, 'f'], [client.send('GET', path).status, verified()])
    check('a signed link works on the web surface', [True, 't'], [client.send('GET', path, web=True, headers={'Accept': 'text/html'}).status in (200, 302), verified()])


def prefixes():
    """Raw addresses that a proxy or a careless rule could read as the API prefix."""
    client = login('alice')
    for path in ('/API/app/pipeline', '/api/App/pipeline', '//api/app/pipeline', '/api//app/pipeline', '/api/app//pipeline', '/api%2Fapp/pipeline', '/%61pi/app/pipeline',
                 '/api/app/../pipeline', '/api/app/%2e%2e/pipeline', '/api/app/pipeline/..', '/api/app/api/app/pipeline', '/api/app/pipeline%2Fx', '/api/other', '/api/app', '/api/app/login', '/api/app/crm', '/index.php/api/app/pipeline'):
        reply = client.send('GET', path, web=True, org=ORGS['A'])
        check(f'refused: {path}', [404, 'not_found', True], [reply.status, reply.code, 'no-store' in reply.headers.get('cache-control', '')])


def isolation():
    reset_limits()
    alice = USERS['alice']

    def enter(client, org):
        return client.send('POST', '/workspace/enter', {'workspace_id': ORGS[org]})

    # T1: one tab writes in A after another tab opened B, in React and in Vue.
    client, name = login('alice', select='A'), f'A-T1-{RUN}'
    check('T1: another tab opens B', [200, 200], [enter(client, 'B').status, client.send('POST', '/workspace/select', {'org_id': ORGS['B']}, web=True).status])
    reply = client.send('POST', '/pipeline', lead(name), org=ORGS['A'])
    check('T1: the write goes to A only', [201, 'A', {'A': 1}], [reply.status, where(reply.org), rows(name)])
    for method, path, body in (('PATCH', '', {**lead('B-T1'), 'version': 1}), ('POST', '/stage', {'version': 1, 'stage': 'pitched'}), ('GET', '', None)):
        check(f'T1: {method} {path or "lead"} of A under B', 404, client.send(method, f'/pipeline/{LEADS["A"]}{path}', body, org=ORGS['B']).status)
    check('T1: the lead of A is untouched', '1|lead', DB.one(f"SELECT version,stage FROM pipeline_entries WHERE id='{LEADS['A']}'"))

    # T2: a slow read of A ends after B was opened.
    for point, lock in (('before', ('member', ORGS['A'], alice)), ('during', ('read',))):
        client = login('alice', select='A')
        hold = Hold(*lock)
        late = client.later('GET', '/pipeline', org=ORGS['A'])
        hold.wait()
        opened = enter(client, 'B').status
        hold.release()
        reply = late.result()
        check(f'T2 {point}: the late answer holds data of A and says so', [200, 200, 'A', ['A']], [opened, reply.status, where(reply.org), sorted({entry['brand_name'][0] for entry in reply.json['entries']})])
        after = client.send('GET', '/pipeline', org=ORGS['B'])
        check(f'T2 {point}: the next read of B shows only B', [200, 'B', ['B']], [after.status, where(after.org), sorted({entry['brand_name'][0] for entry in after.json['entries']})])

    # T2 session: a slow read saves nothing over what a Vue tab did meanwhile.
    client = login('alice', web=True, select='A')
    hold = Hold('member', ORGS['A'], alice)
    late = client.later('GET', '/pipeline', org=ORGS['A'])
    hold.wait()
    chosen = client.send('POST', '/workspace/select', {'org_id': ORGS['B']}, web=True).status
    hold.release()
    check('T2 session: the read ends after the choice', [200, 200], [chosen, late.result().status])
    seen = client.send('GET', '/pipeline', web=True)
    check('T2 session: the Vue tabs stay on B', ['B'], sorted({entry['brand_name'][0] for entry in seen.json['entries']}))

    client = login('alice', web=True, select='A')
    check('T2 session: a one-time link waits for a Vue page', 302, client.send('POST', '/lead-links', {'label': 'Synthetic'}, web=True, headers={'Accept': 'text/html'}).status)
    hold = Hold('read')
    late = client.later('GET', '/pipeline', org=ORGS['A'])
    hold.wait()
    first = client.send('GET', '/workspaces', web=True).status
    hold.release()
    check('T2 session: another page used up the flash', [200, 200], [first, late.result().status])
    check('T2 session: a used one-time link does not come back', None, client.send('GET', '/partner/media-kit', web=True).json.get('issuedLink'))

    # T3: a slow write in A commits while B is opened. T4: the browser gives up on a write that has started.
    for point, lock in (('before', 'member'), ('during', 'write')):
        client, name = login('alice', select='A'), f'A-T3-{point}-{RUN}'
        hold = Hold(lock, ORGS['A'], alice)
        write = client.later('POST', '/pipeline', lead(name), org=ORGS['A'])
        hold.wait()
        check(f'T3 {point}: nothing is visible yet', {}, rows(name))
        opened = enter(client, 'B').status
        hold.release()
        reply = write.result()
        check(f'T3 {point}: one row, in A, answered for A', [200, 201, 'A', {'A': 1}], [opened, reply.status, where(reply.org), rows(name)])

        name = f'A-T4-{point}-{RUN}'
        method, path, body, headers = client.build('POST', '/pipeline', lead(name), org=ORGS['A'])
        hold = Hold(lock, ORGS['A'], alice)
        raw = socket.create_connection(('127.0.0.1', PORT))
        raw.sendall(f'{method} {path} HTTP/1.1\r\n'.encode() + ''.join(f'{key}: {value}\r\n' for key, value in headers.items()).encode()
                    + f'Content-Length: {len(body)}\r\nConnection: close\r\n\r\n{body}'.encode())
        hold.wait()
        raw.close()
        hold.release()
        until(lambda: DB.one("SELECT count(*) FROM pg_stat_activity WHERE usename='weavdash_app' AND state<>'idle'") == '0', 'The abandoned request did not end.')
        found = rows(name)
        parts = [int(DB.one(f"SELECT count(*) FROM {table} t JOIN pipeline_entries e ON e.id=t.{key} WHERE e.brand_name='{name}'")) for table, key in (('pipeline_activities', 'pipeline_entry_id'), ('audit_logs', 'subject_id'))]
        check(f'T4 {point}: saved completely or not at all', [True, [sum(found.values())] * 2], [found in ({}, {'A': 1}), parts])
        check(f'T4 {point}: checking again shows the truth', sum(found.values()), len(client.send('GET', f'/pipeline?q={name}', org=ORGS['A']).json['entries']))

    # T5: a thousand mixed requests, twenty at a time, while Vue tabs keep switching.
    client, order = login('alice', select='A'), random.Random(20261224)
    wrong, expected, answers = [], {}, {}

    def mixed(kind, org, name):
        other = 'B' if org == 'A' else 'A'
        return kind, org, name, {
            'write': lambda: client.send('POST', '/pipeline', lead(name), org=ORGS[org], keep=False),
            'read': lambda: client.send('GET', '/pipeline', org=ORGS[org], keep=False),
            'cross': lambda: client.send('PATCH', f'/pipeline/{LEADS[other]}', {**lead(name), 'version': 1}, org=ORGS[org], keep=False),
            'select': lambda: client.send('POST', '/workspace/select', {'org_id': ORGS[org]}, web=True, keep=False)}[kind]()

    for turn in range(50):
        jobs = [('write', 'AB'[n % 2]) for n in range(12)] + [('read', 'AB'[n % 2]) for n in range(5)] + [('cross', order.choice('AB'))] + [('select', order.choice('AB')) for _ in range(2)]
        order.shuffle(jobs)
        for job in [POOL.submit(mixed, kind, org, f'{org}-T5-{RUN}-{turn}-{n}') for n, (kind, org) in enumerate(jobs)]:
            kind, org, name, reply = job.result()
            answers[f'{kind} {reply.status}'] = answers.get(f'{kind} {reply.status}', 0) + 1
            if kind == 'write' and reply.status == 201:
                expected[name] = org
            if kind in ('read', 'write') and reply.org != ORGS[org]:
                wrong.append(f'{name}: answered for another workspace')
            if kind == 'read' and any(entry['brand_name'][0] != org for entry in reply.json.get('entries', [])):
                wrong.append(f'{name}: shows another workspace')
    names = {value: key for key, value in ORGS.items()}
    stored = {name: names[org] for name, org in (line.split('|') for line in DB(f"SELECT brand_name,org_id FROM pipeline_entries WHERE brand_name LIKE '_-T5-{RUN}-%'"))}
    check('T5: wrong answers', [], wrong)
    check('T5: every write is stored once, in the workspace it named', [True, '600'], [stored == expected, DB.one(f"SELECT count(*) FROM pipeline_entries WHERE brand_name LIKE '_-T5-{RUN}-%'")])
    check('T5: answers', {'write 201': 600, 'read 200': 250, 'cross 404': 50, 'select 200': 100}, answers)

    # T6: names that give no access.
    client, name = login('alice', select='A'), f'A-T6-{RUN}'
    answers = {client.send('POST', '/pipeline', lead(name), org=org).raw for org in (ORGS['foreign'], ORGS['paused'], str(uuid.uuid4()))}
    check('T6: foreign, foreign and suspended, and unknown look the same', [1, True], [len(answers), b'membership_revoked' in next(iter(answers))])
    for label, org in (('missing', None), ('empty', ''), ('not a UUID', 'A'), ('upper case', ORGS['A'].upper()), ('two values', f"{ORGS['A']}, {ORGS['B']}"), ('trailing text', ORGS['A'] + "'")):
        reply = client.send('POST', '/pipeline', lead(name), org=org)
        check(f'T6: header {label}', [422, 'workspace_required'], [reply.status, reply.code])
    check('T6: nothing was written', {}, rows(name))

    # T8: a step in the session while other requests run. It is kept, or the person is asked again.
    for turn in range(3):
        client = login('pending')
        before, hold = client.copy(), Hold('owners')
        DB(f"UPDATE users SET admin_totp_counter=NULL WHERE id={USERS['pending']}")
        late = before.later('GET', '/session/context')
        hold.wait()
        step = client.later('POST', '/account/authenticator/verify', {'code': totp()})
        hold.wait(2)
        hold.release()
        old, reply = late.result(), step.result()
        check(f'T8 authenticator {turn}: accepted', [200, 200], [old.status, reply.status])
        client.cookies.update(reply.cookies)
        check(f'T8 authenticator {turn}: the step is kept', 'choose_workspace', client.copy().send('GET', '/session/context').json.get('next'))
        client.cookies.update(old.cookies)
        again = client.send('GET', '/session/context')
        check(f'T8 authenticator {turn}: with the older cookie it goes on, or signs in again', True, again.status == 401 or again.json.get('next') in ('choose_workspace', 'authenticator_check'))
    brand = login('brand', web=True, check_code=True, select='brand')
    code = brand.send('POST', '/partner-join-link', {'link_id': None}, web=True).json['code']
    for label, org in (('alone', 'B'), ('beside a read', 'A')):
        client = login('alice', select=org)
        if label == 'alone':
            client.send('POST', '/join/prepare', {'code': code}, web=True)
            check('T8 invitation: the API names it as the next step', 'invitation', client.send('GET', '/session/context', org=ORGS[org]).json.get('next'))
        else:
            hold = Hold('read')
            late = client.later('GET', '/pipeline', org=ORGS[org])
            hold.wait()
            client.send('POST', '/join/prepare', {'code': code}, web=True)
            hold.release()
            late.result()
        reply = client.send('POST', '/join/accept', {'consent': True}, web=True)
        check(f'T8 invitation {label}: kept', 200, reply.status)
        check(f'T8 invitation {label}: one partnership', '1', DB.one(f"SELECT count(*) FROM partnerships WHERE creator_org_id='{ORGS[org]}'"))

    # T9: signing out while a read or a write is running.
    for kind, lock in (('read', ('read',)), ('write', ('write', ORGS['A']))):
        client, name = login('alice', select='A'), f'A-T9-{RUN}'
        before, hold = client.copy(), Hold(*lock)
        late = before.later(*(('GET', '/pipeline') if kind == 'read' else ('POST', '/pipeline', lead(name))), org=ORGS['A'])
        hold.wait()
        out = client.send('POST', '/logout')
        hold.release()
        old = late.result()
        check(f'T9 {kind}: signed out', [200, 'sign_in'], [out.status, out.json.get('next')])
        late_cookies = Client({**before.cookies, **old.cookies})
        check(f'T9 {kind}: no cookie opens the session again', [401, 401, 401], [c.send('GET', '/pipeline', org=ORGS['A']).status for c in (client, before.copy(), late_cookies)])
        if kind == 'write':
            check('T9 write: what was reported is stored', {'A': 1} if old.status == 201 else {}, rows(name))


def session():
    """Signing out with the cookie from before an authenticator check also ends the session that replaced it."""
    reset_limits()
    client = login('owner')
    before = client.copy()
    verify(client, 'owner')
    check('the old cookie no longer reads', 401, before.copy().send('GET', '/session/context').status)
    check('the new one does', 200, client.send('GET', '/session/context').status)
    check('sign-out with the old cookie', 200, before.send('POST', '/logout').status)
    check('the new session has ended', 401, client.send('GET', '/session/context').status)

    # Replacements are recorded in Redis. Without it, sign-out still ends the session it carries (D52).
    client = login('alice')
    before = client.copy()
    compose('stop', 'redis')
    try:
        check('sign-out without Redis', 200, client.send('POST', '/logout').status)
        check('the session has ended without Redis', 401, before.send('GET', '/session/context').status)
    finally:
        compose('up', '-d', '--wait', '--no-deps', 'redis')


def cached_routes():
    compose('exec', '-T', 'app', 'php', 'artisan', 'route:cache')
    try:
        reset_limits()
        prefixes()
        sample(['guest', 'pending', 'manager', 'viewer'])
        links_closed = Client().send('GET', '/verify-email/1/x?signature=x').status
        check('signed links stay closed', 404, links_closed)
    finally:
        compose('exec', '-T', 'app', 'php', 'artisan', 'route:clear')


GROUPS = {'sample': sample, 'csrf': csrf, 'limits': limits, 'links': links, 'prefixes': prefixes, 'isolation': isolation, 'session': session, 'cached': cached_routes}


def main():
    global COMPOSE, ENVIRONMENT, PORT, DB, LOCKS, SEALED, USERS, ORGS, LEADS
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--project', default='weavdash-api-check')
    parser.add_argument('--port', type=int, default=8014)
    parser.add_argument('--only', nargs='+', choices=list(GROUPS), help='Run these groups only')
    parser.add_argument('--code', type=Path, help='Do not build; use app/, routes/ and bootstrap/app.php of this src folder with an existing image')
    args = parser.parse_args()
    if not re.fullmatch(r'weavdash-api-check[a-z0-9-]*', args.project) or not 1024 <= args.port <= 65535:
        parser.error('Use a weavdash-api-check* project and a port between 1024 and 65535.')
    # Held until the end, so that a second run cannot take the same project and remove it.
    lock = open(Path(tempfile.gettempdir()) / f'{args.project}.lock', 'w')
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        raise SystemExit(f'The project {args.project} is in use by another run. Choose another name.') from None
    PORT, ENVIRONMENT = args.port, {**os.environ, 'API_CHECK_PORT': str(args.port)}
    for resource in ('ps -a', 'volume ls'):
        if subprocess.run(['docker', *resource.split(), '-q', '--filter', f'label=com.docker.compose.project={args.project}'], check=True, capture_output=True, text=True).stdout.strip():
            raise SystemExit(f'Refusing to reuse the project {args.project}. Remove it first or choose another name.')
    with tempfile.TemporaryDirectory(prefix='weavdash-api-check-') as directory:
        COMPOSE = ['docker', 'compose', '--env-file', 'src/.env', '-p', args.project, '-f', 'compose.yaml', '-f', 'compose.api-check.yaml']
        if args.code:
            code = args.code.resolve()
            override = Path(directory) / 'code.yaml'
            override.write_text('services:\n  app:\n    volumes:\n' + ''.join(f"      - '{code / part}:/var/www/html/{part}:ro'\n" for part in ('app', 'routes', 'bootstrap/app.php')))
            COMPOSE += ['-f', str(override)]
        started = time.monotonic()
        try:
            if not args.code:
                compose('build', 'app', 'migrate')
            # Nothing is uploaded here, so the scanner is not started.
            compose('up', '-d', '--wait', 'postgres', 'redis')
            compose('run', '--rm', '-T', '--no-deps', 'migrate')
            compose('run', '--rm', '-T', '--no-deps', 'migrate', 'php', 'scripts/grant-runtime.php')
            compose('up', '-d', '--wait', '--no-deps', 'app')
            DB, LOCKS, USERS, ORGS = Sql(), Sql(), {}, {}
            SEALED = php(f"echo json_encode(['password' => Illuminate\\Support\\Facades\\Hash::make('{PASSWORD}'), 'totp' => encrypt('{TOTP}')]);")
            for name in [*ACCOUNTS, 'alice', 'newcomer', 'brand', 'stranger']:
                if name != 'guest':
                    person(name, verified=name not in ('unverified', 'newcomer'), enrolled=name in ('owner', 'pending', 'brand'))
            workspace('sample', 'owner', **{name: 'member' if name in ('unverified', 'suspended', 'closing', 'revoked') else name
                                            for name in ACCOUNTS if name not in ('guest', 'owner', 'pending')})
            workspace('pending', 'pending')
            for name in ('A', 'B'):
                workspace(name, 'stranger', alice='admin')
            workspace('foreign', 'stranger')
            workspace('paused', 'stranger')
            workspace('brand', 'brand', kind='brand')
            DB(f"INSERT INTO platform_suspensions(subject,org_id,reason,suspended_by) VALUES('workspace','{ORGS['paused']}','Synthetic',{USERS['stranger']})")
            LEADS = {name: stored_lead(name, f'{name}-lead') for name in ('A', 'B')}
            print(f'Server ready after {time.monotonic() - started:.0f} s', flush=True)
            for name in args.only or GROUPS:
                begun, count, failures = time.monotonic(), PASSED, len(FAILED)
                GROUPS[name]()
                print(f'{name}: {PASSED - count} passed, {len(FAILED) - failures} failed, {time.monotonic() - begun:.0f} s', flush=True)
        finally:
            compose('down', '--volumes', '--remove-orphans', fail=False)
    print(f'API surface: {PASSED} checks passed, {len(FAILED)} failed.')
    return 1 if FAILED else 0


if __name__ == '__main__':
    sys.exit(main())
