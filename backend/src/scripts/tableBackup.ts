/**
 * Dated in-database table backups: "<Table>_backup_YYYYMMDD".
 * Pure helpers + a thin DB layer that takes any Prisma-like client.
 */

export interface SqlClient {
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
  $transaction<T>(fn: (tx: SqlClient) => Promise<T>): Promise<T>;
}

export interface BackupResult { backup: string; rows: number }
export interface BackupInfo { name: string; rows: number; ageDays: number }

const BACKUP_RE = /^(.+)_backup_(\d{4})(\d{2})(\d{2})$/;
const DAY_MS = 86_400_000;

export const REMINDER = [
  '*** IN-DATABASE COPY ONLY ***',
  'Protects against bad writes/migrations on this table, NOT against losing the database.',
  'The copy has no indexes or constraints. For full protection also take a Neon branch/snapshot.',
  'Backups are NOT automatic to clean up: drop them later with db:backup:drop.',
].join('\n');

export function buildBackupName(table: string, now: Date): string {
  const y = now.getUTCFullYear().toString().padStart(4, '0');
  const m = (now.getUTCMonth() + 1).toString().padStart(2, '0');
  const d = now.getUTCDate().toString().padStart(2, '0');
  return `${table}_backup_${y}${m}${d}`;
}

export function isBackupName(name: string): boolean {
  return BACKUP_RE.test(name);
}

export function assertBackupName(name: string): void {
  if (!isBackupName(name)) {
    throw new Error(`"${name}" is not a backup table name (expected <Table>_backup_YYYYMMDD)`); // principles-exempt: P2-raw-error CLI-only, no HTTP response
  }
}

export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

async function publicTables(c: SqlClient): Promise<string[]> {
  const rows = await c.$queryRawUnsafe<Array<{ table_name: string }>>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
  );
  return rows.map((r) => r.table_name);
}

async function countRows(c: SqlClient, table: string): Promise<number> {
  const rows = await c.$queryRawUnsafe<Array<{ n: bigint | number }>>(
    `SELECT COUNT(*) AS n FROM ${quoteIdent(table)}`,
  );
  return Number(rows[0]?.n ?? 0);
}

export async function backupTable(c: SqlClient, table: string, now: Date = new Date()): Promise<BackupResult> {
  const backup = buildBackupName(table, now);
  return c.$transaction(async (tx) => {
    const existing = await publicTables(tx);
    // Allow-list: real public tables only; never backup tables or Prisma internals.
    if (!existing.includes(table) || isBackupName(table) || table.startsWith('_prisma')) {
      throw new Error(`Unknown table "${table}"`); // principles-exempt: P2-raw-error CLI-only, no HTTP response
    }
    if (existing.includes(backup)) {
      throw new Error(`Backup "${backup}" already exists; refusing to overwrite (drop it first)`); // principles-exempt: P2-raw-error CLI-only, no HTTP response
    }
    await tx.$executeRawUnsafe(`CREATE TABLE ${quoteIdent(backup)} AS TABLE ${quoteIdent(table)}`);
    const src = await countRows(tx, table);
    const dst = await countRows(tx, backup);
    if (src !== dst) {
      throw new Error(`Row count mismatch (source ${src}, backup ${dst}); rolled back`); // principles-exempt: P2-raw-error CLI-only, no HTTP response
    }
    return { backup, rows: dst };
  });
}

export async function listBackups(c: SqlClient, now: Date = new Date()): Promise<BackupInfo[]> {
  const names = (await publicTables(c)).filter(isBackupName).sort();
  const out: BackupInfo[] = [];
  for (const name of names) {
    const m = BACKUP_RE.exec(name);
    if (!m) continue;
    const created = Date.UTC(Number(m[2]), Number(m[3]) - 1, Number(m[4]));
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    out.push({ name, rows: await countRows(c, name), ageDays: Math.round((today - created) / DAY_MS) });
  }
  return out;
}

export async function dropBackup(c: SqlClient, name: string, confirm: boolean): Promise<{ dropped: boolean }> {
  assertBackupName(name);
  if (!(await publicTables(c)).includes(name)) {
    throw new Error(`Backup "${name}" does not exist`); // principles-exempt: P2-raw-error CLI-only, no HTTP response
  }
  if (!confirm) return { dropped: false };
  await c.$executeRawUnsafe(`DROP TABLE ${quoteIdent(name)}`);
  return { dropped: true };
}
