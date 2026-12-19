import express from "express";
import { timingSafeEqual, createHash, randomUUID } from "node:crypto";
import { reputationPolicySummary, suggestReputationPoints } from "../world/reputation-policy.js";
import { progressionFor } from "../world/game-progression.js";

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

  async function appendParticipationEvent(client, event) {
    const head = await client.query(
      "SELECT last_event_hash FROM world_participation_chain WHERE chain_id=1 FOR UPDATE"
    );
    if (!head.rowCount) throw new Error("Participation audit chain is not initialized");
    const previousHash = head.rows[0].last_event_hash;
    const canonical = JSON.stringify({
      eventType: event.eventType,
      actorType: "operator",
      actorRef: "operator",
      citizenId: event.citizenId ?? null,
      contributionId: event.contributionId ?? null,
      payload: event.payload ?? {},
      previousHash
    });
    const eventHash = createHash("sha256").update(canonical).digest("hex");
    const inserted = await client.query(
      `INSERT INTO world_participation_events
        (event_type, actor_type, actor_ref, citizen_id, contribution_id, payload, canonical_payload, previous_hash, event_hash)
       VALUES ($1,'operator','operator',$2,$3,$4::jsonb,$5,$6,$7)
       RETURNING event_id, created_at`,
      [event.eventType, event.citizenId ?? null, event.contributionId ?? null,
        JSON.stringify(event.payload ?? {}), canonical, previousHash, eventHash]
    );
    await client.query(
      "UPDATE world_participation_chain SET last_event_id=$1, last_event_hash=$2, updated_at=NOW() WHERE chain_id=1",
      [inserted.rows[0].event_id, eventHash]
    );
    return { eventId: inserted.rows[0].event_id, eventHash, previousHash };
  }

  const allowedContributionTypes = new Set([
    "mapping","heritage","environment","accessibility","translation",
    "research","community-care","software","education","other"
  ]);
  const allowedContributionReviews = new Set(["verified","rejected","needs_revision"]);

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
      if (client) if (client) await client.query("ROLLBACK").catch(() => {});
      console.error("Operator order update failed:", error.message);
      res.status(500).json({ ok: false, error: "به‌روزرسانی سفارش ناموفق بود." });
    } finally {
      client?.release();
    }
  });


  router.get("/world/citizens", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    try {
      const result = await pool.query(
        `SELECT citizen.public_id, citizen.public_alias, citizen.display_name,
                citizen.account_status, citizen.identity_model, citizen.public_profile,
                citizen.created_at,
                COUNT(contribution.contribution_id) FILTER (WHERE contribution.review_status='verified')::int AS verified_contributions,
                COALESCE(SUM(contribution.reputation_points) FILTER (WHERE contribution.review_status='verified'),0)::int AS reputation_points
         FROM world_citizens citizen
         LEFT JOIN world_contributions contribution ON contribution.citizen_id=citizen.citizen_id
         GROUP BY citizen.citizen_id
         ORDER BY citizen.created_at DESC LIMIT $1`, [limit]
      );
      return res.json({ ok: true, citizens: result.rows, count: result.rowCount });
    } catch (error) {
      console.error("World citizen listing failed:", error.message);
      return res.status(500).json({ ok: false, error: "دریافت شهروندان دیجیتال ناموفق بود." });
    }
  });

  router.post("/world/citizens", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim() : "";
    const publicAlias = typeof req.body?.publicAlias === "string" ? req.body.publicAlias.trim() : "";
    const publicProfile = req.body?.publicProfile === true;
    if (!/^[\p{L}\p{M}\p{N}_ \u200c\u200d-]{2,40}$/u.test(publicAlias)) return res.status(400).json({ ok: false, error: "نام نمایشی عمومی باید ۲ تا ۴۰ نویسه باشد." });
    if (displayName.length < 2 || displayName.length > 80) return res.status(400).json({ ok: false, error: "نام نمایشی باید ۲ تا ۸۰ نویسه باشد." });
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const created = await client.query(
        `INSERT INTO world_citizens(public_id, public_alias, display_name, public_profile)
         VALUES ($1,$2,$3,$4)
         RETURNING public_id, public_alias, display_name, account_status, identity_model, public_profile, created_at`,
        [randomUUID(), publicAlias, displayName, publicProfile]
      );
      const citizen = created.rows[0];
      const audit = await appendParticipationEvent(client, {
        eventType: "citizen.created", citizenId: (await client.query("SELECT citizen_id FROM world_citizens WHERE public_id=$1", [citizen.public_id])).rows[0].citizen_id,
        payload: { publicId: citizen.public_id, publicAlias: citizen.public_alias, identityModel: citizen.identity_model, publicProfile: citizen.public_profile }
      });
      await client.query("COMMIT");
      return res.status(201).json({ ok: true, citizen, audit });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      if (error.code === "23505") return res.status(409).json({ ok: false, error: "این نام نمایشی قبلاً ثبت شده است." });
      console.error("World citizen creation failed:", error.message);
      return res.status(500).json({ ok: false, error: "ثبت شهروند دیجیتال ناموفق بود." });
    } finally { client?.release(); }
  });

  router.patch("/world/citizens/:publicId/status", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const publicId = String(req.params.publicId || "").toLowerCase();
    const status = req.body?.status;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(publicId)) return res.status(400).json({ ok: false, error: "شناسه شهروند معتبر نیست." });
    if (!["active","suspended"].includes(status)) return res.status(400).json({ ok: false, error: "وضعیت شهروند معتبر نیست." });
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const updated = await client.query(
        "UPDATE world_citizens SET account_status=$2, updated_at=NOW() WHERE public_id=$1 RETURNING citizen_id, public_id, public_alias, account_status",
        [publicId, status]
      );
      if (!updated.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ ok: false, error: "شهروند پیدا نشد." }); }
      const citizen = updated.rows[0];
      const audit = await appendParticipationEvent(client, {
        eventType: "citizen.status_changed", citizenId: citizen.citizen_id,
        payload: { publicId, status }
      });
      await client.query("COMMIT");
      return res.json({ ok: true, citizen: { public_id: citizen.public_id, public_alias: citizen.public_alias, account_status: citizen.account_status }, audit });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      console.error("World citizen status update failed:", error.message);
      return res.status(500).json({ ok: false, error: "تغییر وضعیت شهروند ناموفق بود." });
    } finally { client?.release(); }
  });

  router.get("/world/contributions", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const status = typeof req.query.status === "string" && ["pending","verified","rejected","needs_revision"].includes(req.query.status) ? req.query.status : null;
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    try {
      const result = await pool.query(
        `SELECT contribution.public_id, contribution.contribution_type, contribution.title,
                contribution.summary, contribution.evidence_url, contribution.source_slug,
                contribution.review_status, contribution.reputation_points,
                contribution.public_visibility, contribution.reviewer_note,
                contribution.created_at, contribution.reviewed_at,
                citizen.public_id AS citizen_public_id, citizen.public_alias, citizen.display_name
         FROM world_contributions contribution
         JOIN world_citizens citizen ON citizen.citizen_id=contribution.citizen_id
         WHERE ($1::text IS NULL OR contribution.review_status=$1)
         ORDER BY contribution.created_at DESC LIMIT $2`,
        [status, limit]
      );
      return res.json({ ok: true, contributions: result.rows, count: result.rowCount });
    } catch (error) {
      console.error("World contribution listing failed:", error.message);
      return res.status(500).json({ ok: false, error: "دریافت مشارکت‌ها ناموفق بود." });
    }
  });

  router.post("/world/contributions", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const citizenPublicId = String(req.body?.citizenPublicId || "").toLowerCase();
    const type = req.body?.type;
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const summary = typeof req.body?.summary === "string" ? req.body.summary.trim() : "";
    const evidenceUrl = typeof req.body?.evidenceUrl === "string" && req.body.evidenceUrl.trim() ? req.body.evidenceUrl.trim() : null;
    const sourceSlug = typeof req.body?.sourceSlug === "string" && req.body.sourceSlug.trim() ? req.body.sourceSlug.trim().toLowerCase() : null;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(citizenPublicId)) return res.status(400).json({ ok: false, error: "شناسه شهروند معتبر نیست." });
    if (!allowedContributionTypes.has(type)) return res.status(400).json({ ok: false, error: "نوع مشارکت پشتیبانی نمی‌شود." });
    if (title.length < 3 || title.length > 140 || summary.length < 20 || summary.length > 2000) return res.status(400).json({ ok: false, error: "عنوان یا شرح مشارکت معتبر نیست." });
    if (evidenceUrl) {
      try { const parsed = new URL(evidenceUrl); if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password || evidenceUrl.length > 2048) throw new Error("invalid"); }
      catch { return res.status(400).json({ ok: false, error: "مدرک باید یک نشانی HTTPS معتبر باشد." }); }
    }
    if (sourceSlug && !/^[a-z0-9-]{2,100}$/.test(sourceSlug)) return res.status(400).json({ ok: false, error: "شناسه منبع معتبر نیست." });
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      if (sourceSlug) {
        const source = await client.query("SELECT source_id FROM world_data_sources WHERE slug=$1 AND is_public=TRUE LIMIT 1", [sourceSlug]);
        if (!source.rowCount) { await client.query("ROLLBACK"); return res.status(400).json({ ok: false, error: "منبع ثبت‌شده و عمومی پیدا نشد." }); }
      }
      const citizen = await client.query("SELECT citizen_id FROM world_citizens WHERE public_id=$1 AND account_status='active' FOR UPDATE", [citizenPublicId]);
      if (!citizen.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ ok: false, error: "شهروند فعال پیدا نشد." }); }
      const created = await client.query(
        `INSERT INTO world_contributions(public_id,citizen_id,contribution_type,title,summary,evidence_url,source_slug)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING public_id, contribution_type, title, summary, review_status, reputation_points, created_at`,
        [randomUUID(), citizen.rows[0].citizen_id, type, title, summary, evidenceUrl, sourceSlug]
      );
      const contribution = created.rows[0];
      const audit = await appendParticipationEvent(client, {
        eventType: "contribution.submitted", citizenId: citizen.rows[0].citizen_id,
        contributionId: (await client.query("SELECT contribution_id FROM world_contributions WHERE public_id=$1", [contribution.public_id])).rows[0].contribution_id,
        payload: { publicId: contribution.public_id, type, title, status: "pending" }
      });
      await client.query("COMMIT");
      return res.status(201).json({ ok: true, contribution, audit });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      console.error("World contribution submission failed:", error.message);
      return res.status(500).json({ ok: false, error: "ثبت مشارکت ناموفق بود." });
    } finally { client?.release(); }
  });


  router.get("/world/reputation/policy", async (_req, res) => {
    return res.json({ ok: true, policy: reputationPolicySummary() });
  });

  router.post("/world/contributions/:publicId/recommendation", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const publicId = String(req.params.publicId || "").toLowerCase();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(publicId)) return res.status(400).json({ ok: false, error: "شناسه مشارکت معتبر نیست." });
    try {
      const result = await pool.query(
        "SELECT contribution_type,evidence_url,source_slug FROM world_contributions WHERE public_id=$1 LIMIT 1", [publicId]
      );
      if (!result.rowCount) return res.status(404).json({ ok: false, error: "مشارکت پیدا نشد." });
      const contribution = result.rows[0];
      const recommendation = suggestReputationPoints({
        type: contribution.contribution_type,
        hasHttpsEvidence: Boolean(contribution.evidence_url),
        hasRegisteredSource: Boolean(contribution.source_slug),
        impactScore: Number(req.body?.impactScore),
        qualityScore: Number(req.body?.qualityScore)
      });
      return res.json({ ok: true, recommendation });
    } catch (error) {
      if (error.status === 400) return res.status(400).json({ ok: false, error: error.message });
      console.error("World reputation recommendation failed:", error.message);
      return res.status(500).json({ ok: false, error: "محاسبه پیشنهاد امتیاز ناموفق بود." });
    }
  });

  router.patch("/world/contributions/:publicId/review", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const publicId = String(req.params.publicId || "").toLowerCase();
    const status = req.body?.status;
    const points = req.body?.reputationPoints === undefined ? 0 : Number(req.body.reputationPoints);
    const impactScore = req.body?.impactScore === undefined ? null : Number(req.body.impactScore);
    const qualityScore = req.body?.qualityScore === undefined ? null : Number(req.body.qualityScore);
    const reviewerNote = typeof req.body?.reviewerNote === "string" ? req.body.reviewerNote.trim() : "";
    const publicVisibility = status === "verified" && req.body?.publicVisibility === true;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(publicId)) return res.status(400).json({ ok: false, error: "شناسه مشارکت معتبر نیست." });
    if (!allowedContributionReviews.has(status)) return res.status(400).json({ ok: false, error: "نتیجه بررسی معتبر نیست." });
    if (!Number.isInteger(points) || points < 0 || points > 100 || (status !== "verified" && points !== 0)) return res.status(400).json({ ok: false, error: "امتیاز فقط برای مشارکت تأییدشده و بین صفر تا صد مجاز است." });
    if (status === "verified" && (!Number.isInteger(impactScore) || impactScore < 1 || impactScore > 5 || !Number.isInteger(qualityScore) || qualityScore < 1 || qualityScore > 5)) return res.status(400).json({ ok: false, error: "برای تأیید، امتیاز اثرگذاری و کیفیت از ۱ تا ۵ را مشخص کنید." });
    if (reviewerNote.length > 1000) return res.status(400).json({ ok: false, error: "یادداشت بازبین بیش از حد طولانی است." });
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const updated = await client.query(
        `UPDATE world_contributions
         SET review_status=$2, reputation_points=$3, reviewer_note=$4,
             public_visibility=$5, reviewed_at=NOW(), updated_at=NOW()
         WHERE public_id=$1
         RETURNING contribution_id, citizen_id, public_id, contribution_type, review_status, reputation_points, title, evidence_url, source_slug, public_visibility`,
        [publicId, status, points, reviewerNote || null, publicVisibility]
      );
      if (!updated.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ ok: false, error: "مشارکت پیدا نشد." }); }
      const item = updated.rows[0];
      let recommendation = null;
      if (status === "verified") {
        if (!item.evidence_url && !item.source_slug) {
          await client.query("ROLLBACK");
          return res.status(400).json({ ok: false, error: "برای تأیید مشارکت، مدرک HTTPS یا منبع ثبت‌شده لازم است." });
        }
        recommendation = suggestReputationPoints({ type: item.contribution_type, hasHttpsEvidence: Boolean(item.evidence_url), hasRegisteredSource: Boolean(item.source_slug), impactScore, qualityScore });
        if (points !== recommendation.suggestedPoints && reviewerNote.length < 20) {
          await client.query("ROLLBACK");
          return res.status(400).json({ ok: false, error: "برای تغییر امتیاز پیشنهادی، دلیل بازبین حداقل ۲۰ نویسه‌ای لازم است.", suggestedPoints: recommendation.suggestedPoints });
        }
      }
      const audit = await appendParticipationEvent(client, {
        eventType: "contribution.reviewed", citizenId: item.citizen_id, contributionId: item.contribution_id,
        payload: { publicId, status, reputationPoints: points, publicVisibility,
          policyVersion: recommendation?.policyVersion || null, suggestedPoints: recommendation?.suggestedPoints ?? null,
          impactScore, qualityScore, pointsOverride: recommendation ? points !== recommendation.suggestedPoints : false }
      });
      await client.query("COMMIT");
      return res.json({ ok: true, contribution: { public_id: item.public_id, title: item.title, review_status: item.review_status, reputation_points: item.reputation_points, public_visibility: item.public_visibility }, recommendation, audit });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      console.error("World contribution review failed:", error.message);
      return res.status(500).json({ ok: false, error: "بازبینی مشارکت ناموفق بود." });
    } finally { client?.release(); }
  });



  router.patch("/world/game/claims/:claimId/review",async(req,res)=>{
    if(!pool) return res.status(503).json({ok:false,error:"پایگاه داده در دسترس نیست."});
    const claimId=String(req.params.claimId||"").toLowerCase(),status=req.body?.status;
    const note=typeof req.body?.reviewerNote==="string"?req.body.reviewerNote.trim():"";
    const requestedXp=req.body?.xpAwarded===undefined?null:Number(req.body.xpAwarded);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(claimId)) return res.status(400).json({ok:false,error:"شناسه گزارش معتبر نیست."});
    if(!["approved","rejected","needs_revision"].includes(status)) return res.status(400).json({ok:false,error:"وضعیت بازبینی معتبر نیست."});
    if(note.length>1000||(status!=="approved"&&note.length<5)) return res.status(400).json({ok:false,error:"برای رد یا درخواست اصلاح، دلیل حداقل ۵ نویسه‌ای لازم است."});
    let client;
    try{
      client=await pool.connect();await client.query("BEGIN");
      const selected=await client.query(
        `SELECT claim.claim_id,claim.citizen_id,claim.activity_slug,claim.review_status,activity.base_xp,
                character.total_xp,character.level,character.skill_points
         FROM world_game_activity_claims claim JOIN world_game_activities activity ON activity.slug=claim.activity_slug
         JOIN world_game_characters character ON character.citizen_id=claim.citizen_id
         WHERE claim.claim_id=$1 FOR UPDATE OF claim,character`,[claimId]);
      if(!selected.rowCount){await client.query("ROLLBACK");return res.status(404).json({ok:false,error:"گزارش مأموریت پیدا نشد."});}
      const item=selected.rows[0];
      if(!["pending","needs_revision"].includes(item.review_status)){await client.query("ROLLBACK");return res.status(409).json({ok:false,error:"این گزارش قبلاً نهایی شده است."});}
      const xp=status==="approved"?(requestedXp===null?Number(item.base_xp):requestedXp):0;
      if(!Number.isInteger(xp)||xp<0||xp>Number(item.base_xp)){await client.query("ROLLBACK");return res.status(400).json({ok:false,error:"XP تأییدی باید بین صفر و سقف مأموریت باشد."});}
      const updated=await client.query(
        `UPDATE world_game_activity_claims SET review_status=$2,xp_awarded=$3,reviewer_note=$4,reviewed_at=NOW()
         WHERE claim_id=$1 RETURNING claim_id,citizen_id,activity_slug,review_status,xp_awarded,reviewer_note,reviewed_at`,
        [claimId,status,xp,note||null]);
      let character=null;
      if(status==="approved"){
        const progression=progressionFor(Number(item.total_xp)+xp);
        const changed=await client.query(
          `UPDATE world_game_characters SET total_xp=total_xp+$2,level=$3,
             skill_points=skill_points+CASE WHEN $3>level THEN $3-level ELSE 0 END,updated_at=NOW()
           WHERE citizen_id=$1 RETURNING character_name,total_xp,level,skill_points`,
          [item.citizen_id,xp,progression.level]);
        character=changed.rows[0];
      }
      const audit=await appendParticipationEvent(client,{eventType:"game.activity_claim_reviewed",citizenId:item.citizen_id,
        payload:{claimId,activitySlug:item.activity_slug,status,xpAwarded:xp,reviewerNote:note||null,progressionVersion:"suraya-game-progression-v1"}});
      await client.query("COMMIT");
      return res.json({ok:true,claim:updated.rows[0],character,audit});
    }catch(error){
      if(client) await client.query("ROLLBACK").catch(()=>{});
      console.error("World game activity review failed:",error.message);
      return res.status(500).json({ok:false,error:"بازبینی مأموریت ناموفق بود."});
    }finally{client?.release();}
  });

  router.get("/world/game/claims",async(req,res)=>{
    if(!pool) return res.status(503).json({ok:false,error:"پایگاه داده در دسترس نیست."});
    const status=["pending","approved","rejected","needs_revision"].includes(req.query.status)?req.query.status:"pending";
    const limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit,10)||50));
    try{
      const result=await pool.query(
        `SELECT claim.claim_id,claim.activity_slug,activity.display_name,activity.base_xp,claim.evidence_text,claim.evidence_url,
                claim.review_status,claim.created_at,citizen.public_id,citizen.public_alias
         FROM world_game_activity_claims claim JOIN world_game_activities activity ON activity.slug=claim.activity_slug
         JOIN world_citizens citizen ON citizen.citizen_id=claim.citizen_id
         WHERE claim.review_status=$1 ORDER BY claim.created_at ASC LIMIT $2`,[status,limit]);
      return res.json({ok:true,claims:result.rows,count:result.rowCount});
    }catch(error){console.error("World game claims read failed:",error.message);return res.status(500).json({ok:false,error:"دریافت گزارش‌های مأموریت ناموفق بود."});}
  });

  router.get("/world/participation/audit/verify", async (_req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    try {
      const [events, head] = await Promise.all([
        pool.query("SELECT event_id,canonical_payload,previous_hash,event_hash FROM world_participation_events ORDER BY event_id ASC"),
        pool.query("SELECT last_event_id,last_event_hash FROM world_participation_chain WHERE chain_id=1")
      ]);
      let previousHash = "0".repeat(64);
      let valid = true;
      let checked = 0;
      for (const event of events.rows) {
        const calculated = createHash("sha256").update(event.canonical_payload).digest("hex");
        if (event.previous_hash !== previousHash || event.event_hash !== calculated) { valid = false; break; }
        previousHash = event.event_hash;
        checked += 1;
      }
      const chainHead = head.rows[0] || null;
      if (chainHead && (chainHead.last_event_hash !== previousHash ||
          Number(chainHead.last_event_id || 0) !== Number(events.rows.at(-1)?.event_id || 0))) valid = false;
      if (!chainHead && events.rowCount) valid = false;
      return res.json({ ok: true, chainValid: valid, checkedEvents: checked,
        head: chainHead, integrityModel: "sha256-hash-linked-append-only",
        note: "این بررسی، تغییرات ناسازگار در زنجیرهٔ ثبت‌شده را آشکار می‌کند؛ جایگزین نسخهٔ پشتیبان مستقل یا امضای خارج از پایگاه داده نیست." });
    } catch (error) {
      console.error("World participation audit verification failed:", error.message);
      return res.status(500).json({ ok: false, error: "اعتبارسنجی زنجیره ممیزی ناموفق بود." });
    }
  });

  router.get("/world/participation/audit", async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: "پایگاه داده در دسترس نیست." });
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    try {
      const [events, head] = await Promise.all([
        pool.query("SELECT event_id,event_type,actor_type,citizen_id,contribution_id,payload,canonical_payload,previous_hash,event_hash,created_at FROM world_participation_events ORDER BY event_id DESC LIMIT $1", [limit]),
        pool.query("SELECT last_event_id,last_event_hash,updated_at FROM world_participation_chain WHERE chain_id=1")
      ]);
      return res.json({ ok: true, events: events.rows, head: head.rows[0] || null, auditMode: "append-only-hash-linked" });
    } catch (error) {
      console.error("World participation audit failed:", error.message);
      return res.status(500).json({ ok: false, error: "دریافت دفتر ممیزی ناموفق بود." });
    }
  });

  return router;
}
