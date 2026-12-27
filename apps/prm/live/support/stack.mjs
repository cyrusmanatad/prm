// What run.py started: the accounts, PostgreSQL seen by an independent observer, and locks that hold requests back.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';

export const { users, orgs, run, password, totp, compose, folder } = JSON.parse(process.env.PRM_LIVE);
export const server = process.env.PRM_API_TARGET;

const [program, ...options] = compose;
const inside = (...args) => [...options, 'exec', '-T', ...args];
const PSQL = ['postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-qAtX', '-U', 'postgres', '-d', 'weavdash'];
const docker = (...args) => execFileSync(program, inside(...args), { cwd: folder, encoding: 'utf8' }).trim();

export const sql = (text) => docker(...PSQL, '-c', text);
/** The same without waiting, for a statement that a lock holds back. */
export const sqlLater = (text) => promisify(execFile)(program, inside(...PSQL, '-c', text), { cwd: folder });
/** The rows of a query as objects. Large numbers come as text only if the query casts them. */
export const rows = (query) => JSON.parse(sql(`SELECT coalesce(json_agg(r), '[]') FROM (${query}) r`));
/** A value as it stands in SQL. */
export const quoted = (value) =>
    value === null || value === undefined ? 'NULL' : `'${String(value).replaceAll("'", "''")}'`;

export function reset() {
    docker('redis', 'redis-cli', 'FLUSHALL'); // the limits
    sql('DELETE FROM sessions');
}
export const sessionsOf = (name) => Number(sql(`SELECT count(*) FROM sessions WHERE user_id=${users[name]}`));

/** Unique also when the same stack is used for several runs. */
let number = Date.now() % 1e8;
/** A verified account of its own for one journey, with the password of the others. Returns its name. */
export function person(label, { enrolled = false } = {}) {
    const name = `${label}-${++number}`;
    users[name] = Number(
        sql(`INSERT INTO users(name,email,password,email_verified_at,admin_totp_secret,admin_totp_confirmed_at,created_at,updated_at)
             SELECT '${name}','${name}-${run}@example.test',password,now(),admin_totp_secret,admin_totp_confirmed_at,now(),now()
             FROM users WHERE id=${users[enrolled ? 'guarded' : 'solo']} RETURNING id`),
    );
    return name;
}

/** A workspace of its own for one journey. `members` maps names of people to roles. Returns its ID. */
export function workspace(name, members, experience = 'partner') {
    const id = randomUUID();
    const all = Object.entries({ 'new-owner': 'owner', ...members });
    sql(`BEGIN; INSERT INTO organizations(id,name,kind,experience) VALUES('${id}',${quoted(name)},'creator','${experience}');
         INSERT INTO memberships(org_id,user_id,role) VALUES ${all.map(([who, role]) => `('${id}',${users[who]},'${role}')`).join()}; COMMIT`);
    return id;
}

/** A plan that allows so many leads. A Professional needs one, and others are free without it. */
export function plan(org, leads) {
    const id = randomUUID();
    sql(`INSERT INTO pilot_plan_versions(id,name,version,quotas) VALUES('${id}','${id}',1,'{"pipeline_entries":${leads}}');
         INSERT INTO pilot_assignments(id,org_id,plan_id,version,starts_at,ends_at)
         VALUES('${randomUUID()}','${org}','${id}',1,now() - interval '1 day',now() + interval '1 day')`);
}

/** Leads that are there before the journey starts. Times are SQL expressions. Returns their IDs. */
export function seed(org, list) {
    const leads = list.map((lead) => ({ id: randomUUID(), stage: 'lead', value: '0', currency: 'PHP', ...lead }));
    const time = (value) => value ?? 'now()';
    sql(`BEGIN; INSERT INTO pipeline_entries(id,org_id,brand_name,contact_name,contact_email,notes,stage,value_minor,currency,next_action_due,created_at,updated_at)
         VALUES ${leads
             .map(
                 ({ id, name, contact, email, notes = '', stage, value, currency, due, created }) =>
                     `('${id}','${org}',${quoted(name)},${quoted(contact)},${quoted(email)},${quoted(notes)},'${stage}',${value},'${currency}',${due ?? 'NULL'},${time(created)},${time(created)})`,
             )
             .join()};
         INSERT INTO pipeline_activities(id,org_id,actor_id,pipeline_entry_id,kind,body,occurred_at)
         VALUES ${leads
             .map(
                 ({ id, created, active }) =>
                     `('${randomUUID()}','${org}',${users['new-owner']},'${id}','created','Lead captured.',${time(active ?? created)})`,
             )
             .join()}; COMMIT`);
    return leads.map(({ id }) => id);
}

/** Every lead of a workspace with this name, as it is stored, with what was logged about it. Newest first. */
export const stored = (org, name) =>
    rows(`SELECT e.id, e.brand_name, e.contact_name, e.contact_email, e.notes, e.stage, e.value_minor::text, e.currency, e.version,
          to_char(e.next_action_due AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS due,
          (SELECT json_agg(a.kind ORDER BY a.occurred_at, a.id) FROM pipeline_activities a WHERE a.pipeline_entry_id=e.id) AS history,
          (SELECT count(*) FROM audit_logs l WHERE l.subject_id=e.id) AS audits
          FROM pipeline_entries e WHERE e.org_id='${org}' AND e.brand_name=${quoted(name)} ORDER BY e.created_at DESC`);

/** In which workspaces a lead that this person added is, and how often: `{ <id>: 1 }`. */
export const whereIs = (name, person) =>
    Object.fromEntries(
        rows(`SELECT e.org_id, count(*) FROM pipeline_entries e JOIN pipeline_activities a ON a.pipeline_entry_id=e.id
              WHERE e.brand_name=${quoted(name)} AND a.kind='created' AND a.actor_id=${users[person]} GROUP BY 1`).map(
            ({ org_id, count }) => [org_id, count],
        ),
    );

/** What someone else does to a lead meanwhile. */
export const change = (id, set) =>
    sql(`UPDATE pipeline_entries SET ${set}, version=version+1, updated_at=now() WHERE id='${id}'`);

const LOCKS = {
    /** A request stops after its session was read, before it does anything. */
    member: ({ org, user }) => `SELECT 1 FROM memberships WHERE org_id='${org}' AND user_id=${users[user]} FOR UPDATE`,
    /** A lead is being written, inside the transaction. */
    write: ({ org }) => `SELECT pg_advisory_xact_lock(hashtextextended('pilot:${org}',0))`,
    /** A list or a lead is being read. */
    read: () => 'LOCK TABLE pipeline_entries IN ACCESS EXCLUSIVE MODE',
    /** The memberships are being read, for the session too. */
    session: () => 'LOCK TABLE memberships IN ACCESS EXCLUSIVE MODE',
};
const waiting = () =>
    Number(sql(`SELECT count(*) FROM pg_stat_activity WHERE usename='weavdash_app' AND wait_event_type='Lock'`));
const working = () =>
    Number(sql(`SELECT count(*) FROM pg_stat_activity WHERE usename='weavdash_app' AND state<>'idle'`));

export async function until(condition, message, seconds = 20) {
    const end = Date.now() + seconds * 1000;
    while (!(await condition())) {
        if (Date.now() > end) throw new Error(message);
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
}
/** Laravel has finished everything that it was asked. */
export const settled = () => until(() => working() === 0, 'A request did not end.');

const held = new Set();
/** Really slow requests: PostgreSQL stops them at a chosen point until `release`, which can change something first. */
export async function hold(kind, about) {
    const psql = spawn(program, inside(...PSQL), { cwd: folder, stdio: ['pipe', 'pipe', 'inherit'] });
    const lines = createInterface({ input: psql.stdout })[Symbol.asyncIterator]();
    const say = async (text) => {
        psql.stdin.write(`${text};\n\\echo done\n`);
        for (;;) {
            const { value, done } = await lines.next();
            if (done) throw new Error(`PostgreSQL ended at: ${text}`);
            if (value === 'done') return;
        }
    };
    const lock = {
        /** So many requests have arrived and wait. */
        reached: (count = 1) => until(() => waiting() >= count, `No request reached the lock (${kind}).`),
        release: async (first = 'SELECT 1') => {
            if (!held.delete(lock)) return;
            await say(`${first}; COMMIT`);
            psql.stdin.end();
        },
    };
    held.add(lock);
    await say(`BEGIN; ${LOCKS[kind](about ?? {})}`);
    return lock;
}
/** After a journey that failed in between. */
export const releaseAll = () => Promise.all([...held].map((lock) => lock.release()));
