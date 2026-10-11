/* CLI: ts-node src/scripts/table-backup.ts <backup|list|drop> [args] */
import { PrismaClient } from '@prisma/client';
import { backupTable, listBackups, dropBackup, REMINDER, SqlClient } from './tableBackup';

async function main(): Promise<void> {
  const [cmd, arg, flag] = process.argv.slice(2);
  const prisma = new PrismaClient();
  const client = prisma as unknown as SqlClient;
  try {
    if (cmd === 'backup' && arg) {
      const r = await backupTable(client, arg);
      console.log(`Created ${r.backup} (${r.rows} rows, counts verified).`);
    } else if (cmd === 'list') {
      const rows = await listBackups(client);
      if (rows.length === 0) console.log('No backup tables.');
      rows.forEach((b) => console.log(`${b.name}\t${b.rows} rows\t${b.ageDays} day(s) old`));
    } else if (cmd === 'drop' && arg) {
      const r = await dropBackup(client, arg, flag === '--confirm');
      console.log(r.dropped ? `Dropped ${arg}.` : `DRY RUN: would drop ${arg}. Re-run with --confirm to drop.`);
    } else {
      console.error('Usage: backup <Table> | list | drop <Table_backup_YYYYMMDD> [--confirm]');
      process.exitCode = 2;
    }
    console.log(`\n${REMINDER}`);
  } catch (e) {
    console.error(`Error: ${e instanceof Error ? e.message : String(e)}`);
    console.error(`\n${REMINDER}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void main();
