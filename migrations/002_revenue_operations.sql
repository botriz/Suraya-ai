ALTER TABLE suraya_orders
  ADD COLUMN IF NOT EXISTS quoted_amount NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS quoted_currency VARCHAR(8),
  ADD COLUMN IF NOT EXISTS operator_note TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

ALTER TABLE suraya_orders ALTER COLUMN quoted_currency DROP DEFAULT;
ALTER TABLE suraya_orders ALTER COLUMN quoted_currency DROP NOT NULL;
UPDATE suraya_orders SET quoted_currency = NULL WHERE quoted_amount IS NULL;

CREATE TABLE IF NOT EXISTS suraya_order_events (
  id BIGSERIAL PRIMARY KEY,
  public_id TEXT NOT NULL REFERENCES suraya_orders(public_id) ON DELETE CASCADE,
  event_type VARCHAR(80) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS suraya_order_events_public_id_created_idx
  ON suraya_order_events(public_id, created_at DESC);

-- Keep an audit trail from the moment an order is created, not only after
-- an operator changes its status.
CREATE OR REPLACE FUNCTION suraya_record_order_created()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO suraya_order_events (public_id, event_type, details)
  VALUES (
    NEW.public_id,
    'order.created',
    jsonb_build_object(
      'status', NEW.status,
      'service_code', NEW.service_code,
      'service_title', NEW.service_title
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS suraya_orders_created_event ON suraya_orders;
CREATE TRIGGER suraya_orders_created_event
AFTER INSERT ON suraya_orders
FOR EACH ROW
EXECUTE FUNCTION suraya_record_order_created();
