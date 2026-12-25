import { createHash, timingSafeEqual } from "node:crypto";

export function hashOwnerToken(token) {
  return createHash("sha256").update(String(token || ""), "utf8").digest("hex");
}

function safeHexEqual(left, right) {
  const a = Buffer.from(String(left || ""), "hex");
  const b = Buffer.from(String(right || ""), "hex");
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

function safeTextEqual(left, right) {
  const a = Buffer.from(String(left || ""), "utf8");
  const b = Buffer.from(String(right || ""), "utf8");
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

// Once a recovered credential exists, the previous environment token is revoked.
export async function verifyOwnerToken({ pool, supplied, getOwnerToken }) {
  if (!supplied) return false;
  if (pool) {
    try {
      const result = await pool.query(
        "SELECT token_hash FROM world_owner_credentials WHERE singleton_id=1 LIMIT 1"
      );
      if (result.rowCount) return safeHexEqual(hashOwnerToken(supplied), result.rows[0].token_hash);
    } catch {
      return false;
    }
  }
  return safeTextEqual(supplied, getOwnerToken?.() || "");
}
