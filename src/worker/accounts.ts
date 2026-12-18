/**
 * Withdrawal from kan-game.app (DATA_CONTRACT.md「退会」). The ID is recorded
 * as deleted in the same batch as its records go. A request checked just
 * before can still write once; sweepDeletedAccounts removes that later.
 */

/**
 * The tables that hold an account's records, in the order they are deleted
 * (a table referring to another goes first). None yet: the records come with
 * the ranking (#3). tests/worker-accounts.test.ts fails when a table with an
 * account_id column is missing here.
 */
export const ACCOUNT_TABLES: readonly string[] = [];

export async function deleteAccount(
  db: D1Database,
  accountId: string,
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT INTO deleted_accounts (account_id, deleted_at) VALUES (?, ?)
         ON CONFLICT(account_id) DO NOTHING`,
      )
      .bind(accountId, Date.now()),
    ...ACCOUNT_TABLES.map((table) =>
      db.prepare(`DELETE FROM ${table} WHERE account_id = ?`).bind(accountId),
    ),
  ]);
}

/** Deletes any record of a deleted ID again (the daily scheduled run). */
export async function sweepDeletedAccounts(db: D1Database): Promise<void> {
  // D1 refuses an empty batch.
  if (ACCOUNT_TABLES.length === 0) return;
  await db.batch(
    ACCOUNT_TABLES.map((table) =>
      db.prepare(
        `DELETE FROM ${table}
         WHERE account_id IN (SELECT account_id FROM deleted_accounts)`,
      ),
    ),
  );
}
