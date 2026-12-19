import express from "express";
import { timingSafeEqual } from "node:crypto";

const allowedStatuses = new Set(["pending", "quoted", "accepted", "in_progress", "delivered", "cancelled"]);
const operatorWritableStatuses = new Set(["pending", "quoted", "in_progress", "delivered", "cancelled"]);

export function createOperatorRouter({ pool, getToken }) {
  const router = express.Router();

  function authorize(req, res, next) {
    const expected = getToken();
    const supplied = req.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] || "";
    const actualBuffer = Buffer.from(supplied);
    const expectedBuffer = Buffer.from(expected || "");
    if (!expected || actualBuffer.length !== expectedBuffer.length || actualBuffer.length === 0 ||
        !timingSafeEqual(actualBuffer, expectedBuffer)) {
      return res.status(401).json({ ok: false, error: "دسترسی مدیر تأیید نشد." });
    }
    next();
  }

  router.use(authorize);

  router.get("/orders", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const status = typeof req.query.status === "string" && allowedStatuses.has(req.query.status) ? req.query.status : null;
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    try {
      const result = await pool.query(
        `SELECT public_id, customer_name, customer_email, service_code, service_title,
                details, status, quoted_amount, quoted_currency, operator_note,
                delivery_note, delivery_url, created_at, updated_at, delivered_at
         FROM suraya_orders
         WHERE ($1::text IS NULL OR status = $1)
         ORDER BY created_at DESC
         LIMIT $2`,
        [status, limit]
      );
      res.json({ ok: true, orders: result.rows });
    } catch (error) {
      console.error("Operator order listing failed:", error.message);
      res.status(500).json({ ok: false, error: "دریافت سفارش‌ها ناموفق بود." });
    }
  });

  router.get("/orders/:publicId/events", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const publicId = String(req.params.publicId || "").trim();
    if (!/^SUR-[A-F0-9]{10}$/.test(publicId)) {
      return res.status(400).json({ ok: false, error: "کد سفارش معتبر نیست." });
    }
    try {
      const result = await pool.query(
        `SELECT event_type, details, created_at
         FROM suraya_order_events
         WHERE public_id = $1
         ORDER BY created_at DESC
         LIMIT 100`,
        [publicId]
      );
      return res.json({ ok: true, events: result.rows });
    } catch (error) {
      console.error("Operator order history failed:", error.message);
      return res.status(500).json({ ok: false, error: "دریافت تاریخچه سفارش ناموفق بود." });
    }
  });

  router.patch("/orders/:publicId", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const publicId = String(req.params.publicId || "").trim();
    const status = req.body?.status;
    const note = typeof req.body?.operatorNote === "string" ? req.body.operatorNote.trim() : null;
    const amount = req.body?.quotedAmount === null || req.body?.quotedAmount === undefined || req.body?.quotedAmount === ""
      ? null : Number(req.body.quotedAmount);
    const currency = typeof req.body?.quotedCurrency === "string" ? req.body.quotedCurrency.trim().toUpperCase() : null;
    const deliveryNote = typeof req.body?.deliveryNote === "string" ? req.body.deliveryNote.trim() : null;
    const deliveryUrl = typeof req.body?.deliveryUrl === "string" && req.body.deliveryUrl.trim() ? req.body.deliveryUrl.trim() : null;
    if (!/^SUR-[A-F0-9]{10}$/.test(publicId)) return res.status(400).json({ ok: false, error: "کد سفارش معتبر نیست." });
    if (!operatorWritableStatuses.has(status)) return res.status(400).json({ ok: false, error: "تأیید پیشنهاد قیمت فقط باید توسط مشتری انجام شود." });
    if (note !== null && note.length > 2000) return res.status(400).json({ ok: false, error: "یادداشت بیش از حد طولانی است." });
    if (deliveryNote !== null && deliveryNote.length > 2000) return res.status(400).json({ ok: false, error: "توضیحات تحویل بیش از حد طولانی است." });
    if (deliveryUrl !== null) {
      try {
        const parsed = new URL(deliveryUrl);
        if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password || deliveryUrl.length > 2048) throw new Error("invalid URL");
      } catch {
        return res.status(400).json({ ok: false, error: "پیوند تحویل باید یک نشانی HTTPS معتبر و بدون اطلاعات ورود باشد." });
      }
    }
    if (status === "delivered" && !deliveryNote && !deliveryUrl) return res.status(400).json({ ok: false, error: "برای تحویل سفارش، توضیح تحویل یا پیوند فایل الزامی است." });
    if (amount !== null && (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000)) return res.status(400).json({ ok: false, error: "مبلغ پیشنهادی معتبر نیست." });
    if (amount !== null && !currency) return res.status(400).json({ ok: false, error: "برای ثبت مبلغ، واحد پول را صریح انتخاب کنید." });
    if (status === "quoted" && (amount === null || !currency)) return res.status(400).json({ ok: false, error: "برای ارسال پیشنهاد قیمت، مبلغ و واحد پول الزامی است." });
    if (currency && !["USD", "IRR", "IRT", "EUR"].includes(currency)) return res.status(400).json({ ok: false, error: "واحد پول پشتیبانی نمی‌شود." });

    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const updated = await client.query(
        `UPDATE suraya_orders
         SET status = $2,
             operator_note = COALESCE($3, operator_note),
             quoted_amount = COALESCE($4, quoted_amount),
             quoted_currency = CASE WHEN $4::numeric IS NULL THEN quoted_currency ELSE $5 END,
             updated_at = NOW(),
             delivered_at = CASE WHEN $2 = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
             delivery_note = COALESCE($6, delivery_note),
             delivery_url = COALESCE($7, delivery_url)
         WHERE public_id = $1
           AND (
             ($2 = 'pending' AND status = 'pending') OR
             ($2 = 'quoted' AND status IN ('pending', 'quoted')) OR
             ($2 = 'in_progress' AND status = 'accepted') OR
             ($2 = 'delivered' AND status = 'in_progress') OR
             ($2 = 'cancelled' AND status IN ('pending', 'quoted', 'accepted', 'in_progress'))
           )
         RETURNING public_id, status, quoted_amount, quoted_currency, operator_note,
                   delivery_note, delivery_url, updated_at, delivered_at`,
        [publicId, status, note, amount, currency, deliveryNote, deliveryUrl]
      );
      if (!updated.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ ok: false, error: "سفارشی با این کد پیدا نشد." });
      }
      await client.query(
        "INSERT INTO suraya_order_events (public_id, event_type, details) VALUES ($1, $2, $3)",
        [publicId, "operator.status_changed", JSON.stringify({ status, note, amount, currency, deliveryNote, deliveryUrl })]
      );
      await client.query("COMMIT");
      res.json({ ok: true, order: updated.rows[0] });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      console.error("Operator order update failed:", error.message);
      res.status(500).json({ ok: false, error: "به‌روزرسانی سفارش ناموفق بود." });
    } finally {
      client?.release();
    }
  });

  return router;
}
