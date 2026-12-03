import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { SCHEMA_SQL } from "./schema";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;

export interface Db {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
}

const g = globalThis as unknown as { __aicDb?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    // Railway's private network (*.railway.internal) needs no SSL; its public proxy does.
    const useSsl = process.env.PGSSL === "true" || /rlwy\.net|sslmode=require/.test(url);
    const pool = new Pool({
      connectionString: url,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      max: 5,
    });
    return {
      query: async (sql, params) => (await pool.query(sql, params as any[])).rows,
      exec: async (sql) => {
        await pool.query(sql);
      },
    };
  }

  // Local development: an embedded Postgres (PGlite) stored in .data/pglite
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.waitReady;
  return {
    query: async (sql, params) => (await db.query(sql, params as any[])).rows as any[],
    exec: async (sql) => {
      await db.exec(sql);
    },
  };
}

async function init(): Promise<Db> {
  const db = await connect();
  await db.exec(SCHEMA_SQL);
  // Dark theme: move players saved with the old light-mode colours to their dark-mode steps.
  await db.exec(`
    update participants set color = case color
      when '#257de0' then '#338ced' when '#f47230' then '#e76624' when '#00b894' then '#00a888'
      when '#6a4ce2' then '#9887ef' when '#ec4647' then '#eb6263' when '#008a17' then '#0aac23'
      when '#ee7fac' then '#e24d8b' when '#f2a600' then '#d28e05' else color end;
  `);
  const { seedIfEmpty } = await import("./seed");
  await seedIfEmpty(db);
  return db;
}

export function getDb(): Promise<Db> {
  if (!g.__aicDb) {
    g.__aicDb = init().catch((err) => {
      g.__aicDb = undefined;
      throw err;
    });
  }
  return g.__aicDb;
}

export async function q<T = Row>(sql: string, params?: unknown[]): Promise<T[]> {
  return (await getDb()).query<T>(sql, params);
}

export const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
export const numOrNull = (v: unknown): number | null =>
  v === null || v === undefined ? null : Number(v);
