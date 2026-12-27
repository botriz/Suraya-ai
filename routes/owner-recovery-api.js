import express from "express";
import { createHmac, createHash, randomInt, randomUUID, randomBytes, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import { hashOwnerToken } from "../utils/owner-auth.js";

const sha256 = value => createHash("sha256").update(String(value), "utf8").digest("hex");
const safeHexEqual = (left, right) => {
  const a = Buffer.from(String(left || ""), "hex");
  const b = Buffer.from(String(right || ""), "hex");
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
};
const normalizePhone = value => {
  const digits = String(value || "").replace(/[\s()-]/g, "");
  if (/^09\d{9}$/.test(digits)) return "+98" + digits.slice(1);
  if (/^989\d{9}$/.test(digits)) return "+" + digits;
  if (/^\+989\d{9}$/.test(digits)) return digits;
  return "";
};

export function createOwnerRecoveryRouter({ pool, rateLimit = (_req,_res,next)=>next() } = {}) {
  const router = express.Router();
  const pepper = () => String(process.env.SURAYA_OTP_PEPPER || "");
  const codeHash = (id, code) => createHmac("sha256", pepper()).update(id + ":" + code).digest("hex");

  async function sendEmail(to, code) {
    const subject = "بازیابی کلید امنیتی مالک ثریا";
    const text = "کد بازیابی کلید امنیتی مالک ثریا: " + code +
      "\nاین کد ۱۰ دقیقه اعتبار دارد و فقط یک‌بار قابل استفاده است. آن را در اختیار هیچ‌کس قرار ندهید.";
    if (process.env.RESEND_API_KEY && process.env.SURAYA_EMAIL_FROM) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.SURAYA_EMAIL_FROM, to: [to], subject, text })
      });
      if (!response.ok) throw new Error("EMAIL_DELIVERY_FAILED");
      return;
    }
    if (process.env.SURAYA_SMTP_HOST && process.env.SURAYA_SMTP_USER && process.env.SURAYA_SMTP_PASS && process.env.SURAYA_EMAIL_FROM) {
      const transporter = nodemailer.createTransport({
        host: process.env.SURAYA_SMTP_HOST,
        port: Number(process.env.SURAYA_SMTP_PORT || 465),
        secure: String(process.env.SURAYA_SMTP_SECURE || "true") === "true",
        auth: { user: process.env.SURAYA_SMTP_USER, pass: process.env.SURAYA_SMTP_PASS }
      });
      await transporter.sendMail({ from: process.env.SURAYA_EMAIL_FROM, to, subject, text });
      return;
    }
    throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  }

  async function sendPhone(to, code) {
    if (process.env.KAVENEGAR_API_KEY && process.env.SURAYA_KAVENEGAR_TEMPLATE) {
      const url = new URL("https://api.kavenegar.com/v1/" +
        encodeURIComponent(process.env.KAVENEGAR_API_KEY) + "/verify/lookup.json");
      url.searchParams.set("receptor", to);
      url.searchParams.set("token", code);
      url.searchParams.set("template", process.env.SURAYA_KAVENEGAR_TEMPLATE);
      const response = await fetch(url);
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.return?.status !== 200) throw new Error("SMS_DELIVERY_FAILED");
      return;
    }
    throw new Error("SMS_PROVIDER_NOT_CONFIGURED");
  }

  router.get("/methods", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const emailDestination = String(process.env.SURAYA_OWNER_RECOVERY_EMAIL || "").trim();
    const emailProvider = Boolean(
      (process.env.RESEND_API_KEY && process.env.SURAYA_EMAIL_FROM) ||
      (process.env.SURAYA_SMTP_HOST && process.env.SURAYA_SMTP_USER &&
       process.env.SURAYA_SMTP_PASS && process.env.SURAYA_EMAIL_FROM)
    );
    const phoneDestination = normalizePhone(process.env.SURAYA_OWNER_RECOVERY_PHONE);
    const phoneProvider = Boolean(process.env.KAVENEGAR_API_KEY && process.env.SURAYA_KAVENEGAR_TEMPLATE);
    return res.json({
      ok: true,
      channels: {
        email: { available: Boolean(emailDestination && emailProvider) },
        phone: { available: Boolean(phoneDestination && phoneProvider) }
      }
    });
  });

  router.post("/request", rateLimit, async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!pool) return res.status(503).json({ ok:false, error:"پایگاه دادهٔ بازیابی در دسترس نیست." });
    if (Buffer.byteLength(pepper(), "utf8") < 32) return res.status(503).json({ ok:false, error:"تنظیم امنیتی بازیابی هنوز کامل نشده است." });
    const channel = req.body?.channel === "phone" ? "phone" : req.body?.channel === "email" ? "email" : "";
    if (!channel) return res.status(400).json({ ok:false, error:"روش بازیابی را انتخاب کنید." });
    const destination = channel === "email"
      ? String(process.env.SURAYA_OWNER_RECOVERY_EMAIL || "").trim().toLowerCase()
      : normalizePhone(process.env.SURAYA_OWNER_RECOVERY_PHONE);
    if (!destination) return res.status(503).json({ ok:false, error:"کانال بازیابی مالک هنوز در تنظیمات محرمانهٔ سرور ثبت نشده است." });
    if (channel === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destination)) {
      return res.status(503).json({ ok:false, error:"ایمیل بازیابی سرور معتبر نیست." });
    }
    try {
      const recent = await pool.query(
        "SELECT COUNT(*)::int AS count FROM world_owner_recovery_challenges WHERE channel=$1 AND created_at>NOW()-INTERVAL '30 minutes'",
        [channel]
      );
      if (Number(recent.rows[0]?.count || 0) >= 3) return res.status(429).json({ ok:false, error:"سقف درخواست بازیابی این روش در ۳۰ دقیقه اخیر پر شده است." });
      const id = randomUUID();
      const code = String(randomInt(100000, 1000000));
      await pool.query(
        "INSERT INTO world_owner_recovery_challenges(challenge_id,channel,destination_hash,code_hash,expires_at) VALUES($1,$2,$3,$4,NOW()+INTERVAL '10 minutes')",
        [id, channel, createHmac("sha256", pepper()).update("destination:" + destination).digest("hex"), codeHash(id, code)]
      );
      try {
        if (channel === "email") await sendEmail(destination, code);
        else await sendPhone(destination, code);
      } catch (deliveryError) {
        await pool.query("UPDATE world_owner_recovery_challenges SET consumed_at=NOW() WHERE challenge_id=$1", [id]);
        console.error("Owner recovery delivery failed:", deliveryError.message);
        return res.status(503).json({ ok:false, error:"ارسال کد انجام نشد؛ تنظیمات سرویس ارسال باید بررسی شود." });
      }
      await pool.query(
        "INSERT INTO world_owner_security_events(event_type,channel,details) VALUES('owner.recovery.code_requested',$1,'{}'::jsonb)",
        [channel]
      );
      return res.status(202).json({ ok:true, challengeId:id, expiresInSeconds:600, message:"اگر کانال بازیابی تنظیم شده باشد، کد ارسال شده است." });
    } catch (error) {
      console.error("Owner recovery request failed:", error.message);
      return res.status(500).json({ ok:false, error:"ثبت درخواست بازیابی ناموفق بود." });
    }
  });

  router.post("/verify", rateLimit, async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!pool || Buffer.byteLength(pepper(), "utf8") < 32) return res.status(503).json({ ok:false, error:"سرویس بازیابی در دسترس نیست." });
    const id = String(req.body?.challengeId || "");
    const code = String(req.body?.code || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(id) || !/^\d{6}$/.test(code)) return res.status(400).json({ ok:false, error:"شناسه یا کد بازیابی معتبر نیست." });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const selected = await client.query(
        "SELECT challenge_id,code_hash,expires_at,attempts,verified_at,consumed_at FROM world_owner_recovery_challenges WHERE challenge_id=$1 FOR UPDATE",
        [id]
      );
      if (!selected.rowCount) { await client.query("ROLLBACK"); return res.status(400).json({ok:false,error:"کد بازیابی معتبر نیست یا منقضی شده است."}); }
      const row = selected.rows[0];
      if (row.verified_at || row.consumed_at || new Date(row.expires_at).getTime() <= Date.now() || Number(row.attempts) >= 5) {
        await client.query("ROLLBACK");
        return res.status(400).json({ok:false,error:"کد بازیابی معتبر نیست یا منقضی شده است."});
      }
      const valid = safeHexEqual(codeHash(id, code), row.code_hash);
      await client.query("UPDATE world_owner_recovery_challenges SET attempts=attempts+1 WHERE challenge_id=$1", [id]);
      if (!valid) { await client.query("COMMIT"); return res.status(400).json({ok:false,error:"کد واردشده صحیح نیست."}); }
      const ticket = randomBytes(32).toString("base64url");
      await client.query(
        "UPDATE world_owner_recovery_challenges SET verified_at=NOW(),consumed_at=NOW(),reset_ticket_hash=$2,reset_expires_at=NOW()+INTERVAL '10 minutes' WHERE challenge_id=$1",
        [id, sha256(ticket)]
      );
      await client.query(
        "INSERT INTO world_owner_security_events(event_type,details) VALUES('owner.recovery.contact_verified','{}'::jsonb)"
      );
      await client.query("COMMIT");
      return res.json({ok:true,resetTicket:ticket,expiresInSeconds:600});
    } catch (error) {
      await client.query("ROLLBACK").catch(()=>{});
      console.error("Owner recovery verification failed:", error.message);
      return res.status(500).json({ok:false,error:"تأیید کد بازیابی ناموفق بود."});
    } finally { client.release(); }
  });

  router.post("/reset", rateLimit, async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!pool) return res.status(503).json({ok:false,error:"پایگاه دادهٔ بازیابی در دسترس نیست."});
    const ticket = String(req.body?.resetTicket || "");
    const newToken = String(req.body?.newOwnerKey || "");
    if (ticket.length < 32 || ticket.length > 256 || !/^[a-f0-9]{64}$/i.test(newToken)) {
      return res.status(400).json({ok:false,error:"کلید جدید یا مجوز بازیابی معتبر نیست."});
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const selected = await client.query(
        "SELECT challenge_id FROM world_owner_recovery_challenges WHERE reset_ticket_hash=$1 AND reset_expires_at>NOW() AND reset_used_at IS NULL FOR UPDATE",
        [sha256(ticket)]
      );
      if (!selected.rowCount) { await client.query("ROLLBACK"); return res.status(400).json({ok:false,error:"مجوز بازیابی منقضی یا استفاده شده است."}); }
      await client.query(
        "INSERT INTO world_owner_credentials(singleton_id,token_hash) VALUES(1,$1) ON CONFLICT(singleton_id) DO UPDATE SET token_hash=EXCLUDED.token_hash,updated_at=NOW()",
        [hashOwnerToken(newToken)]
      );
      await client.query("UPDATE world_owner_recovery_challenges SET reset_used_at=NOW() WHERE challenge_id=$1", [selected.rows[0].challenge_id]);
      await client.query(
        "INSERT INTO world_owner_security_events(event_type,details) VALUES('owner.recovery.key_rotated','{}'::jsonb)"
      );
      await client.query("COMMIT");
      return res.json({ok:true,keyRotated:true,message:"کلید قبلی باطل شد. کلید تازه فقط همین یک‌بار نمایش داده می‌شود."});
    } catch (error) {
      await client.query("ROLLBACK").catch(()=>{});
      console.error("Owner recovery reset failed:", error.message);
      return res.status(500).json({ok:false,error:"تعویض کلید مالک ناموفق بود."});
    } finally { client.release(); }
  });

  return router;
}
