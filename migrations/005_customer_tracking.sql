ALTER TABLE suraya_orders
  ADD COLUMN IF NOT EXISTS tracking_token_hash CHAR(64);

CREATE UNIQUE INDEX IF NOT EXISTS suraya_orders_tracking_token_hash_uidx
  ON suraya_orders(tracking_token_hash)
  WHERE tracking_token_hash IS NOT NULL;
