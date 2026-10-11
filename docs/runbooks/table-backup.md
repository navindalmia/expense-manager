# Dated table backup before a risky deploy

In-database copy of one table as `"<Table>_backup_YYYYMMDD"` (UTC date).

WARNING: this is an in-database copy. It protects against bad writes or
migrations on that table, NOT against losing the database. The copy has no
indexes or constraints. For full protection also take a Neon branch/snapshot.
Backups are never cleaned up automatically; drop them later.

## Commands (run from `backend/`)

```
npm run db:backup -- Expense                       # create Expense_backup_20261011
npm run db:backup:list                             # names, row counts, age in days
npm run db:backup:drop -- Expense_backup_20261011            # dry run
npm run db:backup:drop -- Expense_backup_20261011 --confirm  # actually drop
```

- Only tables in the `public` schema are accepted; anything else is rejected.
- An existing backup of the same name is never overwritten.
- Row counts of source and backup are compared inside the transaction; a
  mismatch rolls back.
- `drop` only accepts names matching `<Table>_backup_YYYYMMDD` exactly and
  drops one table per call.

## Pointing at Neon

Copy the connection string from the Neon dashboard and set it for that one
command only. Do not write it to a file or commit it:

```
DATABASE_URL='<paste from Neon dashboard>' npm run db:backup -- Expense
```

(Leading space or `HISTCONTROL=ignorespace` keeps it out of shell history.)

## Dropping later

1. `npm run db:backup:list` (same DATABASE_URL) and confirm the deploy is healthy.
2. Dry run the drop, check the name, then repeat with `--confirm`.

## Checklist

- [ ] Before deploy: `db:backup` per affected table + Neon branch/snapshot taken; after: `db:backup:list` reviewed and backups dropped once the deploy is verified.
