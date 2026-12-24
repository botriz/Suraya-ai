import express from "express";
import { timingSafeEqual } from "node:crypto";

export function createOwnerRulesRouter({ pool, getOwnerToken = () => process.env.SURAYA_OWNER_TOKEN } = {}) {
  const router = express.Router();

  function authorizeOwner(req, res, next) {
    const expected = String(getOwnerToken() || "");
    const supplied = String(req.get("x-suraya-owner-token") || "");
    const a = Buffer.from(supplied);
    const b = Buffer.from(expected);
    if (!expected || a.length !== b.length || a.length === 0 || !timingSafeEqual(a, b)) {
      return res.status(401).json({ ok: false, error: "دسترسی سازنده تأیید نشد." });
    }
    res.set("Cache-Control", "no-store");
    return next();
  }

  router.use(authorizeOwner);

  const validKey = (key) => typeof key === "string" && /^[a-z][a-z0-9._-]{2,79}$/.test(key);
  function validateDefinition(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return "ساختار قوانین باید یک شیء JSON باشد.";
    const encoded = JSON.stringify(value);
    if (Buffer.byteLength(encoded, "utf8") > 32768) return "حجم قوانین نباید از ۳۲ کیلوبایت بیشتر باشد.";
    const forbiddenTrue = new Set([
      "realMoneyEnabled", "cashoutEnabled", "tokenIssuanceEnabled",
      "externalWalletsEnabled", "autonomousPaymentsEnabled",
      "realPropertyTransferEnabled", "financialAssetTradingEnabled"
    ]);
    const inspect = (node) => {
      if (!node || typeof node !== "object") return null;
      for (const [key, child] of Object.entries(node)) {
        if (forbiddenTrue.has(key) && child === true) return key;
        const nested = inspect(child);
        if (nested) return nested;
      }
      return null;
    };
    const unsafe = inspect(value);
    if (unsafe) return "این قابلیت تا زمان ایجاد زیرساخت حقوقی، امنیتی و مالی مستقل قابل فعال‌سازی نیست: " + unsafe;
    return null;
  }

  router.get("/rules", async (_req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    try {
      const result = await pool.query(`
        SELECT r.rule_key,r.title,r.description,r.current_version,r.draft_definition,
               r.draft_reason,r.updated_at,v.definition AS active_definition,
               v.change_reason AS active_change_reason,v.created_at AS active_since
        FROM world_owner_rules r
        LEFT JOIN world_owner_rule_versions v
          ON v.rule_key=r.rule_key AND v.version=r.current_version
        ORDER BY r.rule_key
      `);
      return res.json({ ok: true, authority: "owner-only", rules: result.rows });
    } catch (error) {
      console.error("Owner rules list failed:", error.message);
      return res.status(500).json({ ok: false, error: "دریافت قوانین ناموفق بود." });
    }
  });

  router.get("/rules/:key/history", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    if (!validKey(req.params.key)) return res.status(400).json({ ok: false, error: "شناسه قانون معتبر نیست." });
    try {
      const result = await pool.query(
        "SELECT rule_key,version,definition,change_reason,actor_type,created_at FROM world_owner_rule_versions WHERE rule_key=$1 ORDER BY version DESC LIMIT 100",
        [req.params.key]
      );
      return res.json({ ok: true, history: result.rows, immutable: true });
    } catch (error) {
      console.error("Owner rules history failed:", error.message);
      return res.status(500).json({ ok: false, error: "دریافت سابقه قوانین ناموفق بود." });
    }
  });

  router.put("/rules/:key/draft", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const key = req.params.key;
    const definition = req.body?.definition;
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!validKey(key)) return res.status(400).json({ ok: false, error: "شناسه قانون معتبر نیست." });
    const invalid = validateDefinition(definition);
    if (invalid) return res.status(400).json({ ok: false, error: invalid });
    if (reason.length < 8 || reason.length > 1000) return res.status(400).json({ ok: false, error: "دلیل تغییر باید بین ۸ تا ۱۰۰۰ نویسه باشد." });
    try {
      const result = await pool.query(
        "UPDATE world_owner_rules SET draft_definition=$2::jsonb,draft_reason=$3,updated_at=NOW() WHERE rule_key=$1 RETURNING rule_key,current_version,updated_at",
        [key, JSON.stringify(definition), reason]
      );
      if (!result.rowCount) return res.status(404).json({ ok: false, error: "قانون موردنظر پیدا نشد." });
      return res.json({ ok: true, draft: result.rows[0], publishRequired: true });
    } catch (error) {
      console.error("Owner rule draft save failed:", error.message);
      return res.status(500).json({ ok: false, error: "ذخیره پیش‌نویس قانون ناموفق بود." });
    }
  });

  router.post("/rules/:key/publish", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const key = req.params.key;
    if (!validKey(key)) return res.status(400).json({ ok: false, error: "شناسه قانون معتبر نیست." });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const selected = await client.query(
        "SELECT rule_key,current_version,draft_definition,draft_reason FROM world_owner_rules WHERE rule_key=$1 FOR UPDATE",
        [key]
      );
      if (!selected.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ ok: false, error: "قانون موردنظر پیدا نشد." });
      }
      const row = selected.rows[0];
      if (!row.draft_definition || !row.draft_reason) {
        await client.query("ROLLBACK");
        return res.status(409).json({ ok: false, error: "ابتدا باید پیش‌نویس قانون ذخیره شود." });
      }
      const version = Number(row.current_version) + 1;
      const inserted = await client.query(
        "INSERT INTO world_owner_rule_versions(rule_key,version,definition,change_reason,actor_type) VALUES($1,$2,$3::jsonb,$4,'owner') RETURNING rule_key,version,definition,change_reason,created_at",
        [key, version, JSON.stringify(row.draft_definition), row.draft_reason]
      );
      await client.query(
        "UPDATE world_owner_rules SET current_version=$2,draft_definition=NULL,draft_reason=NULL,updated_at=NOW() WHERE rule_key=$1",
        [key, version]
      );
      await client.query("COMMIT");
      return res.json({ ok: true, published: inserted.rows[0], immutable: true });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      console.error("Owner rule publish failed:", error.message);
      return res.status(500).json({ ok: false, error: "انتشار نسخه جدید قانون ناموفق بود." });
    } finally {
      client.release();
    }
  });

  return router;
}
