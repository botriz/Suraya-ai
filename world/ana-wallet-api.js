import express from "express";
import { createHash, randomUUID } from "node:crypto";

function publicFailure(res, error, message) {
  console.error("ANA wallet request failed:", error.message);
  return res.status(503).json({ ok: false, error: message });
}

export function createAnaWalletRouter({ pool, isDatabaseReady, rateLimit }) {
  const router = express.Router();
  const ready = () => Boolean(pool && isDatabaseReady());
  const unavailable = (res) => res.status(503).json({ ok: false, error: "دفتر کیف‌پول آنا هنوز آماده نیست." });
  const authLimit = typeof rateLimit === "function" ? rateLimit : (_req, _res, next) => next();

  async function sessionFor(req) {
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(String(req.get("authorization") || ""));
    if (!match) return null;
    const sessionHash = createHash("sha256").update(match[1]).digest("hex");
    const result = await pool.query(
      `SELECT session.citizen_id, citizen.public_id, citizen.public_alias
         FROM world_game_sessions session
         JOIN world_citizens citizen ON citizen.citizen_id=session.citizen_id
        WHERE session.session_hash=$1 AND session.revoked_at IS NULL
          AND session.expires_at>NOW() AND citizen.account_status='active'
        LIMIT 1`,
      [sessionHash]
    );
    return result.rows[0] || null;
  }

  async function ensureAccount(client, citizenId) {
    await client.query(
      `INSERT INTO world_wallet_accounts(citizen_id,asset_code)
       VALUES($1,'ANA') ON CONFLICT(citizen_id,asset_code) DO NOTHING`,
      [citizenId]
    );
    const result = await client.query(
      "SELECT wallet_account_id,account_status FROM world_wallet_accounts WHERE citizen_id=$1 AND asset_code='ANA' LIMIT 1",
      [citizenId]
    );
    if (!result.rowCount) throw new Error("ANA_WALLET_ACCOUNT_CREATE_FAILED");
    return result.rows[0];
  }

  async function balanceFor(client, accountId) {
    const result = await client.query(
      "SELECT COALESCE(SUM(amount_ana),0)::text AS balance FROM world_wallet_entries WHERE wallet_account_id=$1",
      [accountId]
    );
    return result.rows[0]?.balance || "0";
  }

  router.get("/", authLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    let client;
    try {
      const citizen = await sessionFor(req);
      if (!citizen) return res.status(401).json({ ok: false, error: "برای مشاهده کیف‌پول، ابتدا وارد جهان ثریا شوید." });
      client = await pool.connect();
      await client.query("BEGIN");
      const account = await ensureAccount(client, citizen.citizen_id);
      const balance = await balanceFor(client, account.wallet_account_id);
      const count = await client.query(
        "SELECT COUNT(*)::int AS total FROM world_wallet_entries WHERE wallet_account_id=$1",
        [account.wallet_account_id]
      );
      await client.query("COMMIT");
      return res.set("Cache-Control", "no-store").json({
        ok: true,
        wallet: {
          accountId: account.wallet_account_id,
          assetCode: "ANA",
          assetName: "آنا",
          balanceAna: balance,
          ledgerEntries: count.rows[0].total,
          accountStatus: account.account_status,
          financialValue: false,
          redeemable: false
        },
        notice: "آنا در این مرحله فقط واحد مجازی داخل جهان ثریا و فاقد ارزش مالی یا امکان تبدیل به ریال و رمزارز است."
      });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return publicFailure(res, error, "دریافت کیف‌پول آنا انجام نشد.");
    } finally { client?.release(); }
  });

  router.get("/history", authLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 50);
    const before = typeof req.query.before === "string" && /^\d+$/.test(req.query.before)
      ? req.query.before : null;
    let client;
    try {
      const citizen = await sessionFor(req);
      if (!citizen) return res.status(401).json({ ok: false, error: "برای مشاهده سوابق، ابتدا وارد جهان ثریا شوید." });
      client = await pool.connect();
      await client.query("BEGIN");
      const account = await ensureAccount(client, citizen.citizen_id);
      const result = await client.query(
        `SELECT entry.entry_id,entry.amount_ana::text AS amount_ana,entry.created_at,
                transaction.transaction_id,transaction.memo,
                CASE WHEN entry.amount_ana < 0 THEN recipient.public_alias ELSE sender.public_alias END AS counterparty_alias
           FROM world_wallet_entries entry
           JOIN world_wallet_transactions transaction ON transaction.transaction_id=entry.transaction_id
           JOIN world_wallet_accounts sender_account ON sender_account.wallet_account_id=transaction.from_account_id
           JOIN world_citizens sender ON sender.citizen_id=sender_account.citizen_id
           JOIN world_wallet_accounts recipient_account ON recipient_account.wallet_account_id=transaction.to_account_id
           JOIN world_citizens recipient ON recipient.citizen_id=recipient_account.citizen_id
          WHERE entry.wallet_account_id=$1 AND ($2::bigint IS NULL OR entry.entry_id<$2::bigint)
          ORDER BY entry.entry_id DESC LIMIT $3`,
        [account.wallet_account_id, before, limit]
      );
      await client.query("COMMIT");
      return res.set("Cache-Control", "no-store").json({ ok: true, assetCode: "ANA", entries: result.rows });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return publicFailure(res, error, "دریافت سوابق کیف‌پول انجام نشد.");
    } finally { client?.release(); }
  });

  router.post("/transfer", authLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    const recipientPublicId = String(req.body?.recipientPublicId || "").trim();
    const amount = Number(req.body?.amountAna);
    const memo = String(req.body?.memo || "").trim();
    const idempotencyKey = String(req.get("idempotency-key") || "").trim();
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(recipientPublicId)) {
      return res.status(400).json({ ok: false, error: "شناسه عمومی دریافت‌کننده معتبر نیست." });
    }
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) {
      return res.status(400).json({ ok: false, error: "مقدار انتقال باید عدد صحیحی بین ۱ تا ۱٬۰۰۰٬۰۰۰ آنا باشد." });
    }
    if (!/^[A-Za-z0-9._:-]{8,80}$/.test(idempotencyKey)) {
      return res.status(400).json({ ok: false, error: "کلید یکتای تراکنش در سربرگ Idempotency-Key الزامی است." });
    }
    if (memo.length > 140) return res.status(400).json({ ok: false, error: "یادداشت انتقال حداکثر ۱۴۰ نویسه است." });

    let client;
    try {
      const sender = await sessionFor(req);
      if (!sender) return res.status(401).json({ ok: false, error: "برای انتقال آنا، ابتدا وارد جهان ثریا شوید." });
      const recipientResult = await pool.query(
        "SELECT citizen_id,public_id,public_alias FROM world_citizens WHERE public_id=$1 AND account_status='active' LIMIT 1",
        [recipientPublicId]
      );
      if (!recipientResult.rowCount) return res.status(404).json({ ok: false, error: "حساب دریافت‌کننده پیدا نشد." });
      const recipient = recipientResult.rows[0];
      if (String(recipient.citizen_id) === String(sender.citizen_id)) {
        return res.status(400).json({ ok: false, error: "انتقال آنا به حساب خودتان امکان‌پذیر نیست." });
      }

      client = await pool.connect();
      await client.query("BEGIN");
      const senderAccount = await ensureAccount(client, sender.citizen_id);
      const recipientAccount = await ensureAccount(client, recipient.citizen_id);
      const locked = await client.query(
        `SELECT wallet_account_id,account_status FROM world_wallet_accounts
          WHERE wallet_account_id=ANY($1::uuid[]) ORDER BY wallet_account_id FOR UPDATE`,
        [[senderAccount.wallet_account_id, recipientAccount.wallet_account_id]]
      );
      if (locked.rowCount !== 2 || locked.rows.some(row => row.account_status !== "active")) {
        await client.query("ROLLBACK");
        return res.status(423).json({ ok: false, error: "یکی از کیف‌پول‌ها فعال نیست." });
      }

      const prior = await client.query(
        `SELECT transaction_id,amount_ana::text,to_account_id,created_at
           FROM world_wallet_transactions
          WHERE from_account_id=$1 AND idempotency_key=$2 LIMIT 1`,
        [senderAccount.wallet_account_id, idempotencyKey]
      );
      if (prior.rowCount) {
        const priorTx = prior.rows[0];
        if (Number(priorTx.amount_ana) !== amount || priorTx.to_account_id !== recipientAccount.wallet_account_id) {
          await client.query("ROLLBACK");
          return res.status(409).json({ ok: false, error: "این کلید یکتا قبلاً برای مقدار دیگری استفاده شده است." });
        }
        const balance = await balanceFor(client, senderAccount.wallet_account_id);
        await client.query("COMMIT");
        return res.set("Cache-Control", "no-store").json({
          ok: true, idempotentReplay: true, transactionId: priorTx.transaction_id,
          amountAna: priorTx.amount_ana, balanceAna: balance
        });
      }

      const balance = BigInt(await balanceFor(client, senderAccount.wallet_account_id));
      if (balance < BigInt(amount)) {
        await client.query("ROLLBACK");
        return res.status(409).json({ ok: false, error: "موجودی آنا برای این انتقال کافی نیست." });
      }

      const transactionId = randomUUID();
      await client.query(
        `INSERT INTO world_wallet_transactions
          (transaction_id,asset_code,from_account_id,to_account_id,amount_ana,idempotency_key,memo)
         VALUES($1,'ANA',$2,$3,$4,$5,$6)`,
        [transactionId, senderAccount.wallet_account_id, recipientAccount.wallet_account_id, amount, idempotencyKey, memo]
      );
      await client.query(
        `INSERT INTO world_wallet_entries(transaction_id,wallet_account_id,amount_ana)
         VALUES($1,$2,$3),($1,$4,$5)`,
        [transactionId, senderAccount.wallet_account_id, -amount,
          recipientAccount.wallet_account_id, amount]
      );
      const nextBalance = (balance - BigInt(amount)).toString();
      await client.query("COMMIT");
      return res.status(201).set("Cache-Control", "no-store").json({
        ok: true, transactionId, assetCode: "ANA", amountAna: String(amount),
        recipientAlias: recipient.public_alias, balanceAna: nextBalance,
        financialValue: false, redeemable: false
      });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      if (error.code === "23505") return res.status(409).json({ ok: false, error: "تراکنش تکراری شناسایی شد؛ سوابق کیف‌پول را بررسی کنید." });
      return publicFailure(res, error, "انتقال آنا انجام نشد.");
    } finally { client?.release(); }
  });

  router.get("/status", (_req, res) => res.json({
    ok: true, assetCode: "ANA", assetName: "آنا", ledger: "postgres-double-entry-append-only",
    accountPerCitizen: true, peerTransfers: true, rewardsIssuance: false,
    rialDeposits: false, rialWithdrawals: false, externalCrypto: false,
    tokenIssuance: false, financialValue: false, redeemable: false
  }));

  return router;
}
