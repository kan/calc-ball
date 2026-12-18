-- The IDs withdrawn from kan-game.app (DATA_CONTRACT.md「退会」). Written by
-- GameService.deleteAccount; the records' tables come with the ranking (#3).
CREATE TABLE deleted_accounts (
  account_id TEXT PRIMARY KEY,
  deleted_at INTEGER NOT NULL
);
