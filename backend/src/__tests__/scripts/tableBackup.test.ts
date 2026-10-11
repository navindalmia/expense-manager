import {
  buildBackupName, isBackupName, quoteIdent, assertBackupName,
  backupTable, listBackups, dropBackup, SqlClient,
} from '../../scripts/tableBackup';

const D = new Date('2026-10-11T23:59:59Z');

function mockClient(rows: Array<Array<Record<string, unknown>>>): { c: SqlClient; q: jest.Mock; e: jest.Mock } {
  const q = jest.fn();
  rows.forEach((r) => q.mockResolvedValueOnce(r));
  const e = jest.fn().mockResolvedValue(0);
  const c: SqlClient = {
    $queryRawUnsafe: q as unknown as SqlClient['$queryRawUnsafe'],
    $executeRawUnsafe: e as unknown as SqlClient['$executeRawUnsafe'],
    $transaction: async <T>(fn: (tx: SqlClient) => Promise<T>): Promise<T> => fn(c),
  };
  return { c, q, e };
}

describe('name helpers', () => {
  it('should build a UTC-dated backup name', () => {
    expect(buildBackupName('Expense', D)).toBe('Expense_backup_20261011');
  });
  it('should recognise only exact backup names', () => {
    expect(isBackupName('Expense_backup_20261011')).toBe(true);
    expect(isBackupName('Expense')).toBe(false);
    expect(isBackupName('Expense_backup_2026101')).toBe(false);
    expect(isBackupName('Expense_backup_20261011; DROP TABLE x')).toBe(false);
  });
  it('should quote identifiers and escape quotes', () => {
    expect(quoteIdent('A"b')).toBe('"A""b"');
  });
  it('should refuse non-backup names', () => {
    expect(() => assertBackupName('Expense')).toThrow(/not a backup/i);
  });
});

describe('backupTable', () => {
  it('should reject injection attempts not in the allow-list', async () => {
    const { c, e } = mockClient([[{ table_name: 'Expense' }]]);
    await expect(backupTable(c, 'Expense; DROP TABLE "User"', D)).rejects.toThrow(/unknown table/i);
    expect(e).not.toHaveBeenCalled();
  });
  it('should refuse to back up a backup table', async () => {
    const { c } = mockClient([[{ table_name: 'Expense_backup_20261001' }]]);
    await expect(backupTable(c, 'Expense_backup_20261001', D)).rejects.toThrow(/unknown table/i);
  });
  it('should refuse to overwrite an existing backup', async () => {
    const { c, e } = mockClient([[{ table_name: 'Expense' }, { table_name: 'Expense_backup_20261011' }]]);
    await expect(backupTable(c, 'Expense', D)).rejects.toThrow(/already exists/i);
    expect(e).not.toHaveBeenCalled();
  });
  it('should create backup and verify counts', async () => {
    const { c, e } = mockClient([[{ table_name: 'Expense' }], [{ n: 5n }], [{ n: 5n }]]);
    const r = await backupTable(c, 'Expense', D);
    expect(e).toHaveBeenCalledWith('CREATE TABLE "Expense_backup_20261011" AS TABLE "Expense"');
    expect(r).toEqual({ backup: 'Expense_backup_20261011', rows: 5 });
  });
  it('should fail (rolling back) when counts differ', async () => {
    const { c } = mockClient([[{ table_name: 'Expense' }], [{ n: 5n }], [{ n: 4n }]]);
    await expect(backupTable(c, 'Expense', D)).rejects.toThrow(/count mismatch/i);
  });
});

describe('listBackups', () => {
  it('should list backups with rows and age in days', async () => {
    const { c } = mockClient([[{ table_name: 'Expense_backup_20261001' }, { table_name: 'User' }], [{ n: 3n }]]);
    expect(await listBackups(c, D)).toEqual([{ name: 'Expense_backup_20261001', rows: 3, ageDays: 10 }]);
  });
});

describe('dropBackup', () => {
  it('should refuse a real table name', async () => {
    const { c, e } = mockClient([]);
    await expect(dropBackup(c, 'Expense', true)).rejects.toThrow(/not a backup/i);
    expect(e).not.toHaveBeenCalled();
  });
  it('should dry-run without confirm', async () => {
    const { c, e } = mockClient([[{ table_name: 'Expense_backup_20261011' }]]);
    expect(await dropBackup(c, 'Expense_backup_20261011', false)).toEqual({ dropped: false });
    expect(e).not.toHaveBeenCalled();
  });
  it('should drop with confirm', async () => {
    const { c, e } = mockClient([[{ table_name: 'Expense_backup_20261011' }]]);
    expect(await dropBackup(c, 'Expense_backup_20261011', true)).toEqual({ dropped: true });
    expect(e).toHaveBeenCalledWith('DROP TABLE "Expense_backup_20261011"');
  });
  it('should error if the backup does not exist', async () => {
    const { c } = mockClient([[]]);
    await expect(dropBackup(c, 'Expense_backup_20261011', true)).rejects.toThrow(/does not exist/i);
  });
});
