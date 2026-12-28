-- Suraya 0.38.0: persistent, non-redeemable ANA in-world wallet ledger.
-- ANA is an internal virtual unit only. No Rial, cash-out, external crypto, minting,
-- exchange, interest, rewards, or financial value is enabled by this migration.

CREATE TABLE IF NOT EXISTS world_wallet_accounts (
  wallet_account_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  asset_code VARCHAR(12) NOT NULL DEFAULT 'ANA' CHECK (asset_code = 'ANA'),
  account_status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (account_status IN ('active','frozen','closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (citizen_id, asset_code),
  UNIQUE (wallet_account_id, asset_code)
);

CREATE TABLE IF NOT EXISTS world_wallet_transactions (
  transaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_code VARCHAR(12) NOT NULL DEFAULT 'ANA' CHECK (asset_code = 'ANA'),
  from_account_id UUID NOT NULL REFERENCES world_wallet_accounts(wallet_account_id) ON DELETE RESTRICT,
  to_account_id UUID NOT NULL REFERENCES world_wallet_accounts(wallet_account_id) ON DELETE RESTRICT,
  amount_ana BIGINT NOT NULL CHECK (amount_ana BETWEEN 1 AND 1000000),
  idempotency_key VARCHAR(80) NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9._:-]{8,80}$'),
  memo VARCHAR(140) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (from_account_id <> to_account_id),
  UNIQUE (from_account_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS world_wallet_transactions_from_created_idx
  ON world_wallet_transactions(from_account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS world_wallet_transactions_to_created_idx
  ON world_wallet_transactions(to_account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS world_wallet_entries (
  entry_id BIGSERIAL PRIMARY KEY,
  transaction_id UUID NOT NULL REFERENCES world_wallet_transactions(transaction_id) ON DELETE RESTRICT,
  wallet_account_id UUID NOT NULL REFERENCES world_wallet_accounts(wallet_account_id) ON DELETE RESTRICT,
  amount_ana BIGINT NOT NULL CHECK (amount_ana <> 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_wallet_entries_account_created_idx
  ON world_wallet_entries(wallet_account_id, created_at DESC);

CREATE OR REPLACE FUNCTION world_wallet_reject_ledger_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'wallet ledger records are append-only';
END;
$$;

DROP TRIGGER IF EXISTS world_wallet_entries_no_update_delete ON world_wallet_entries;
CREATE TRIGGER world_wallet_entries_no_update_delete
BEFORE UPDATE OR DELETE ON world_wallet_entries
FOR EACH ROW EXECUTE FUNCTION world_wallet_reject_ledger_mutation();

DROP TRIGGER IF EXISTS world_wallet_transactions_no_update_delete ON world_wallet_transactions;
CREATE TRIGGER world_wallet_transactions_no_update_delete
BEFORE UPDATE OR DELETE ON world_wallet_transactions
FOR EACH ROW EXECUTE FUNCTION world_wallet_reject_ledger_mutation();

CREATE OR REPLACE FUNCTION world_wallet_assert_balanced_transaction()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  entry_count INTEGER;
  net_amount NUMERIC;
  from_entry_count INTEGER;
  to_entry_count INTEGER;
BEGIN
  SELECT COUNT(*), COALESCE(SUM(entry.amount_ana), 0),
         COUNT(*) FILTER (WHERE entry.wallet_account_id = transaction.from_account_id
                            AND entry.amount_ana = -transaction.amount_ana),
         COUNT(*) FILTER (WHERE entry.wallet_account_id = transaction.to_account_id
                            AND entry.amount_ana = transaction.amount_ana)
    INTO entry_count, net_amount, from_entry_count, to_entry_count
    FROM world_wallet_transactions transaction
    LEFT JOIN world_wallet_entries entry ON entry.transaction_id = transaction.transaction_id
   WHERE transaction.transaction_id = NEW.transaction_id
   GROUP BY transaction.transaction_id, transaction.from_account_id,
            transaction.to_account_id, transaction.amount_ana;
  IF entry_count <> 2 OR net_amount <> 0 OR from_entry_count <> 1 OR to_entry_count <> 1 THEN
    RAISE EXCEPTION 'wallet transaction must contain exactly two correctly matched balanced entries';
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS world_wallet_entries_balance_check ON world_wallet_entries;
CREATE CONSTRAINT TRIGGER world_wallet_entries_balance_check
AFTER INSERT ON world_wallet_entries
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION world_wallet_assert_balanced_transaction();

DROP TRIGGER IF EXISTS world_wallet_transactions_balance_check ON world_wallet_transactions;
CREATE CONSTRAINT TRIGGER world_wallet_transactions_balance_check
AFTER INSERT ON world_wallet_transactions
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION world_wallet_assert_balanced_transaction();

INSERT INTO world_schema_migrations(version)
VALUES ('035_ana_wallet_ledger_foundation')
ON CONFLICT (version) DO NOTHING;
