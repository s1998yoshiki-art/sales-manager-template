export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  NODE_ENV?: string;
};

type D1Value = string | number | boolean | null | ArrayBuffer;

export type Db = {
  all<T = Record<string, unknown>>(sql: string, ...args: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, ...args: unknown[]): Promise<T | undefined>;
  run(sql: string, ...args: unknown[]): Promise<{ changes: number; lastInsertRowid: number }>;
  exec(sql: string): Promise<void>;
  raw: D1Database;
};

function toParams(args: unknown[]): D1Value[] {
  const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
  return flat.map((value) => {
    if (value === undefined) return null;
    if (
      value === null
      || typeof value === 'string'
      || typeof value === 'number'
      || typeof value === 'boolean'
      || value instanceof ArrayBuffer
    ) {
      return value;
    }
    return String(value);
  });
}

export function getDb(env: Env): Db {
  const db = env.DB;

  return {
    async all<T = Record<string, unknown>>(sql: string, ...args: unknown[]): Promise<T[]> {
      const result = await db.prepare(sql).bind(...toParams(args)).all<T>();
      return result.results ?? [];
    },
    async get<T = Record<string, unknown>>(sql: string, ...args: unknown[]): Promise<T | undefined> {
      const row = await db.prepare(sql).bind(...toParams(args)).first<T>();
      return row ?? undefined;
    },
    async run(sql: string, ...args: unknown[]) {
      const result = await db.prepare(sql).bind(...toParams(args)).run();
      return {
        changes: result.meta.changes ?? 0,
        lastInsertRowid: result.meta.last_row_id ?? 0,
      };
    },
    async exec(sql: string) {
      const statements = sql
        .split(';')
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0);
      for (const statement of statements) {
        await db.prepare(statement).run();
      }
    },
    raw: db,
  };
}
