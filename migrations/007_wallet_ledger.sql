-- Wallet foundation: double-entry, append-only ledger.
-- This schema does not itself authorize custody, deposits, or bank payouts.
ALTER TABLE suraya_orders ADD COLUMN IF NOT EXISTS customer_user_id VARCHAR(160);
CREATE INDEX IF NOT EXISTS suraya_orders_customer_user_id_idx ON suraya_orders(customer_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS suraya_wallet_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type VARCHAR(16) NOT NULL CHECK (owner_type IN ('user','platform','system')),
  owner_ref VARCHAR(160) NOT NULL,
  account_type VARCHAR(32) NOT NULL CHECK (account_type IN (
    'customer_available','platform_available','platform_withdrawal_pending','provider_clearing'
  )),
  currency VARCHAR(8) NOT NULL DEFAULT 'IRR' CHECK (currency IN ('IRR')),
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen','closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(owner_type, owner_ref, account_type, currency)
);

CREATE TABLE IF NOT EXISTS suraya_wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key VARCHAR(180) NOT NULL UNIQUE,
  transaction_type VARCHAR(40) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','posted','reversed','failed')),
  reference_type VARCHAR(40),
  reference_id VARCHAR(160),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  posted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS suraya_wallet_entries (
  id BIGSERIAL PRIMARY KEY,
  transaction_id UUID NOT NULL REFERENCES suraya_wallet_transactions(id),
  account_id UUID NOT NULL REFERENCES suraya_wallet_accounts(id),
  entry_type VARCHAR(8) NOT NULL CHECK (entry_type IN ('debit','credit')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency VARCHAR(8) NOT NULL DEFAULT 'IRR' CHECK (currency IN ('IRR')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS suraya_wallet_entries_account_created_idx
  ON suraya_wallet_entries(account_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS suraya_wallet_entries_transaction_idx
  ON suraya_wallet_entries(transaction_id);
CREATE INDEX IF NOT EXISTS suraya_wallet_transactions_created_idx
  ON suraya_wallet_transactions(created_at DESC);

CREATE TABLE IF NOT EXISTS suraya_wallet_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL UNIQUE REFERENCES suraya_wallet_transactions(id),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency VARCHAR(8) NOT NULL DEFAULT 'IRR' CHECK (currency IN ('IRR')),
  destination_provider_ref VARCHAR(180),
  status VARCHAR(20) NOT NULL DEFAULT 'awaiting_provider'
    CHECK (status IN ('awaiting_provider','processing','paid','failed','cancelled')),
  provider_reference VARCHAR(180),
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Platform operating wallet and its separate payout-reserve account.
INSERT INTO suraya_wallet_accounts (owner_type, owner_ref, account_type, currency)
VALUES
  ('platform','main','platform_available','IRR'),
  ('platform','main','platform_withdrawal_pending','IRR'),
  ('system','payment-provider','provider_clearing','IRR')
ON CONFLICT (owner_type, owner_ref, account_type, currency) DO NOTHING;

-- Ledger rows are immutable. Corrections must be represented by reversal entries.
CREATE OR REPLACE FUNCTION suraya_wallet_reject_entry_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Wallet ledger entries are immutable; post a reversal transaction instead';
END;
$$;

DROP TRIGGER IF EXISTS suraya_wallet_entries_immutable_update ON suraya_wallet_entries;
CREATE TRIGGER suraya_wallet_entries_immutable_update
BEFORE UPDATE OR DELETE ON suraya_wallet_entries
FOR EACH ROW EXECUTE FUNCTION suraya_wallet_reject_entry_mutation();

-- A posted transaction must balance exactly in its currency.
CREATE OR REPLACE FUNCTION suraya_wallet_validate_posted_transaction()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  debit_total BIGINT;
  credit_total BIGINT;
  entry_count INTEGER;
BEGIN
  IF NEW.status = 'posted' AND OLD.status IS DISTINCT FROM 'posted' THEN
    SELECT COUNT(*),
           COALESCE(SUM(amount_minor) FILTER (WHERE entry_type='debit'),0),
           COALESCE(SUM(amount_minor) FILTER (WHERE entry_type='credit'),0)
      INTO entry_count, debit_total, credit_total
      FROM suraya_wallet_entries WHERE transaction_id=NEW.id;
    IF entry_count < 2 OR debit_total <= 0 OR debit_total <> credit_total THEN
      RAISE EXCEPTION 'Wallet transaction must have balanced debit and credit entries';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS suraya_wallet_transaction_balance_guard ON suraya_wallet_transactions;
CREATE CONSTRAINT TRIGGER suraya_wallet_transaction_balance_guard
AFTER UPDATE OF status ON suraya_wallet_transactions
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION suraya_wallet_validate_posted_transaction();
