import express from "express";
import { hashOrderTrackingToken } from "../utils/order-tracking.js";

const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export function createCustomerOrderRouter({ pool, isDatabaseReady = () => Boolean(pool) }) {
  const router = express.Router();
  const buckets = new Map();

  function limitResponses(req, res, next) {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const bucket = buckets.get(key) || { start: now, count: 0 };
    if (now - bucket.start >= 10 * 60 * 1000) {
      bucket.start = now;
      bucket.count = 0;
    }
    bucket.count += 1;
    buckets.set(key, bucket);
    if (buckets.size > 5000) {
      for (const [ip, value] of buckets) {
        if (now - value.start >= 10 * 60 * 1000) buckets.delete(ip);
      }
    }
    if (bucket.count > 20) {
      return res.status(429).json({ ok: false, error: "تعداد تلاش‌ها زیاد است؛ چند دقیقه دیگر دوباره تلاش کنید." });
    }
    next();
  }

  router.post("/quote/respond", limitResponses, async (req, res) => {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    const action = req.body?.action;
    if (!tokenPattern.test(token)) {
      return res.status(400).json({ ok: false, error: "کد پیگیری معتبر نیست." });
    }
    if (!["accept", "decline"].includes(action)) {
      return res.status(400).json({ ok: false, error: "پاسخ به پیشنهاد قیمت معتبر نیست." });
    }
    if (!isDatabaseReady() || !pool) {
      return res.status(503).json({ ok: false, error: "سامانه موقتاً در دسترس نیست." });
    }

    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const nextStatus = action === "accept" ? "accepted" : "cancelled";
      const updated = await client.query(
        `UPDATE suraya_orders
         SET status = $2, updated_at = NOW()
         WHERE tracking_token_hash = $1
           AND status = 'quoted'
           AND quoted_amount IS NOT NULL
           AND quoted_currency IS NOT NULL
         RETURNING public_id, status, quoted_amount, quoted_currency, updated_at`,
        [hashOrderTrackingToken(token), nextStatus]
      );

      if (!updated.rowCount) {
        const existing = await client.query(
          `SELECT status, quoted_amount, quoted_currency
           FROM suraya_orders WHERE tracking_token_hash = $1 LIMIT 1`,
          [hashOrderTrackingToken(token)]
        );
        await client.query("ROLLBACK");
        if (!existing.rowCount) {
          return res.status(404).json({ ok: false, error: "کد پیگیری معتبر نیست یا سفارشی پیدا نشد." });
        }
        return res.status(409).json({
          ok: false,
          code: "QUOTE_NOT_ACTIONABLE",
          error: existing.rows[0].status === "quoted"
            ? "پیشنهاد قیمت کامل نیست؛ برای اصلاح آن با پشتیبانی تماس بگیرید."
            : "این پیشنهاد دیگر قابل پاسخ‌گویی نیست."
        });
      }

      const order = updated.rows[0];
      await client.query(
        "INSERT INTO suraya_order_events (public_id, event_type, details) VALUES ($1, $2, $3)",
        [order.public_id, action === "accept" ? "customer.quote_accepted" : "customer.quote_declined",
          JSON.stringify({ status: nextStatus })]
      );
      await client.query("COMMIT");
      return res.set("Cache-Control", "no-store").json({
        ok: true,
        order: {
          public_id: order.public_id,
          status: order.status,
          quoted_amount: order.quoted_amount,
          quoted_currency: order.quoted_currency,
          updated_at: order.updated_at
        },
        message: action === "accept"
          ? "پیشنهاد قیمت تأیید شد. این تأیید به معنی پرداخت نیست."
          : "پیشنهاد قیمت رد شد و سفارش لغو گردید."
      });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      console.error("Customer quote response failed:", error.message);
      return res.status(500).json({ ok: false, error: "ثبت پاسخ شما انجام نشد؛ دوباره تلاش کنید." });
    } finally {
      client?.release();
    }
  });

  return router;
}
