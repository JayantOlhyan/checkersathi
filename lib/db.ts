import fs from "node:fs";
import path from "node:path";
import { AppError } from "./errors";

export type Row = Record<string, unknown>;
export interface Q {
  <T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}
type Driver = {
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
  script(sql: string): Promise<void>;
  close(): Promise<void>;
};

async function pgDriver(url: string): Promise<Driver> {
  const { Pool, types } = await import("pg");
  types.setTypeParser(1082, (v: string) => v); // keep dates as plain YYYY-MM-DD
  // Some hosts, Supabase among them, sign with their own CA. With DATABASE_CA set, the certificate is still checked, against that CA.
  // sslmode has to leave the URL, because pg lets it override the ssl option.
  const ca = process.env.DATABASE_CA?.replace(/\\n/g, "\n");
  const at = new URL(url);
  if (ca) at.searchParams.delete("sslmode");
  const pool = new Pool({ connectionString: at.toString(), max: 5, ...(ca ? { ssl: { ca } } : {}) });
  return {
    async tx(fn) {
      const c = await pool.connect();
      let broken: Error | undefined;
      try {
        await c.query("begin");
        const out = await fn(async (sql, params) => (await c.query(sql, params as unknown[])).rows as never);
        await c.query("commit");
        return out;
      } catch (e) {
        await c.query("rollback").catch((r: Error) => (broken = r));
        throw e;
      } finally {
        c.release(broken);
      }
    },
    async script(sql) { await pool.query(sql); },
    close: () => pool.end(),
  };
}

/** Two processes writing one embedded database would corrupt it. */
function holdLock(file: string) {
  const pid = fs.existsSync(file) ? Number(fs.readFileSync(file, "utf8")) : 0;
  if (pid && pid !== process.pid) {
    let alive = true;
    try { process.kill(pid, 0); } catch { alive = false; }
    if (alive) throw new Error(`The local database is in use by process ${pid}. Stop the app first. If it is not running, delete ${file}`);
  }
  fs.writeFileSync(file, String(process.pid));
  process.once("exit", () => { try { if (fs.readFileSync(file, "utf8") === String(process.pid)) fs.unlinkSync(file); } catch {} });
}

async function liteDriver(dir: string | undefined): Promise<Driver> {
  const { PGlite, types } = await import("@electric-sql/pglite");
  if (dir) { fs.mkdirSync(dir, { recursive: true }); holdLock(`${dir}.lock`); }
  const db = await PGlite.create({ dataDir: dir, parsers: { [types.DATE]: (v: string) => v } });
  return {
    tx: (fn) => db.transaction((t) => fn(async (sql, params) => (await t.query(sql, params)).rows as never)) as never,
    async script(sql) { await db.exec(sql); },
    close: () => db.close(),
  };
}

const dirOf = () => path.join(process.cwd(), "db/migrations");

export async function migrate(d: Driver) {
  await d.script("create table if not exists public.checker_migrations (name text primary key, at timestamptz not null default now())");
  const done = new Set((await d.tx((q) => q<{ name: string }>("select name from public.checker_migrations"))).map((r) => r.name));
  for (const f of fs.readdirSync(dirOf()).filter((f) => f.endsWith(".sql") && !f.endsWith(".down.sql")).sort()) {
    if (done.has(f)) continue;
    await d.script(`begin;\n${fs.readFileSync(path.join(dirOf(), f), "utf8")}\ninsert into public.checker_migrations (name) values ('${f}');\ncommit;`);
  }
}
export async function rollbackLast(d: Driver) {
  const [last] = await d.tx((q) => q<{ name: string }>("select name from public.checker_migrations order by name desc limit 1"));
  if (!last) return null;
  const down = fs.readFileSync(path.join(dirOf(), last.name.replace(/\.sql$/, ".down.sql")), "utf8");
  await d.script(`begin;\n${down}\ndelete from public.checker_migrations where name = '${last.name}';\ncommit;`);
  return last.name;
}

export async function connect(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  if (url) return pgDriver(url);
  if (process.env.CHECKER_DB === "memory") return liteDriver(undefined);
  // A host's own disk is wiped on every deploy, so falling back to it would lose teachers' work.
  if (process.env.NODE_ENV === "production" && process.env.LOCAL_SIGNIN !== "1") throw new Error("DATABASE_URL is required in production");
  return liteDriver(process.env.CHECKER_DB || path.join(process.cwd(), ".data/pg"));
}

const g = globalThis as { __checkerDb?: Promise<Driver> };
/** The embedded database migrates itself. A real DATABASE_URL is migrated only by `npm run db:migrate`. */
export function db() {
  return (g.__checkerDb ??= connect().then(async (d) => {
    if (!process.env.DATABASE_URL) await migrate(d);
    return d;
  }).catch((e) => { g.__checkerDb = undefined; throw e; }));
}

/** Rules the database itself enforces, such as keeping one principal, arrive as this code. */
const ruled = (e: unknown): never => { if ((e as { code?: string }).code === "CS409") throw new AppError(409, (e as Error).message); throw e; };

/** Runs as the table owner. Only for identity: users, codes, sessions, memberships being created, account deletion. */
export async function asSystem<T>(fn: (q: Q) => Promise<T>) {
  return (await db()).tx(fn).catch(ruled);
}
/**
 * Runs under row level security as one signed-in person in one workspace. Everything else goes through here.
 * Without a workspace, only the person's own account records are readable.
 */
export async function asUser<T>(p: { id: string; ws: string | null }, fn: (q: Q) => Promise<T>) {
  return (await db()).tx(async (q) => {
    await q("select set_config('app.user_id', $1, true), set_config('app.workspace_id', $2, true)", [p.id, p.ws ?? ""]);
    await q("set local role checker_app");
    return fn(q);
  }).catch(ruled);
}
