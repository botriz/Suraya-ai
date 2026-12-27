import express from "express";
import { verifyOwnerToken } from "../utils/owner-auth.js";

const IRR = "IRR";

async function ensureUserWallet(pool, userId) {
  const result = await pool.query(
    `INSERT INTO suraya_wallet_accounts (owner_type, owner_ref, account_type, currency)
     VALUES ('user',$1,'customer_available',$2)
     ON CONFLICT (owner_type, owner_ref, account_type, currency)
     DO UPDATE SET owner_ref=EXCLUDED.owner_ref
     RETURNING id, currency, status`,
    [String(userId), IRR]
  );
  return result.rows[0];
}

async function getBalance(pool, accountId) {
  const result = await pool.query(
    `SELECT COALESCE(SUM(CASE WHEN entry_type='credit' THEN amount_minor ELSE -amount_minor END),0)::text AS balance_minor
     FROM suraya_wallet_entries WHERE account_id=$1`,
    [accountId]
  );
  return result.rows[0]?.balance_minor || "0";
}

export function createWalletRouter({
  pool,
  isDatabaseReady = () => Boolean(pool),
  getOwnerToken = () => process.env.SURAYA_OWNER_TOKEN,
  getAuthenticatedUserId = () => null
}) {
  const router = express.Router();

  async function requireDatabase(req, res, next) {
    if (!isDatabaseReady() || !pool) {
      return res.status(503).json({ ok:false, error:"سامانه کیف پول موقتاً در دسترس نیست." });
    }
    res.set("Cache-Control", "no-store");
    next();
  }

  async function requireUser(req, res, next) {
    try {
      const userId = await getAuthenticatedUserId(req);
      if (!userId) {
        return res.status(401).json({
          ok:false,
          code:"AUTH_REQUIRED",
          error:"برای دسترسی به کیف پول، ابتدا باید وارد حساب تأییدشده خود شوید."
        });
      }
      req.walletUserId = String(userId);
      next();
    } catch (error) {
      console.error("Wallet user authentication failed:", error.message);
      return res.status(401).json({ ok:false, error:"احراز هویت حساب کاربری انجام نشد." });
    }
  }

  async function requireOwner(req, res, next) {
    const supplied = req.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] || "";
    try {
      const allowed = await verifyOwnerToken({ pool, supplied, getOwnerToken });
      if (!allowed) return res.status(401).json({ ok:false, error:"دسترسی مالک تأیید نشد." });
      next();
    } catch (error) {
      console.error("Wallet owner authorization failed:", error.message);
      return res.status(401).json({ ok:false, error:"دسترسی مالک تأیید نشد." });
    }
  }

  router.get("/me", requireDatabase, requireUser, async (req,res) => {
    try {
      const account = await ensureUserWallet(pool, req.walletUserId);
      if (account.status !== "active") return res.status(423).json({ok:false,error:"کیف پول این حساب موقتاً مسدود است."});
      const balanceMinor = await getBalance(pool, account.id);
      const tx = await pool.query(
        `SELECT t.id, t.transaction_type, t.status, t.reference_type, t.reference_id, t.created_at,
                e.entry_type, e.amount_minor::text
         FROM suraya_wallet_entries e
         JOIN suraya_wallet_transactions t ON t.id=e.transaction_id
         WHERE e.account_id=$1
         ORDER BY e.created_at DESC, e.id DESC LIMIT 30`,
        [account.id]
      );
      return res.json({
        ok:true,
        wallet:{currency:IRR,balanceMinor,accountStatus:account.status},
        transactions:tx.rows
      });
    } catch (error) {
      console.error("Customer wallet read failed:", error.message);
      return res.status(500).json({ok:false,error:"دریافت اطلاعات کیف پول انجام نشد."});
    }
  });

  router.post("/me/topups", requireDatabase, requireUser, (_req,res) => {
    return res.status(503).json({
      ok:false,
      code:"PAYMENT_PROVIDER_NOT_CONFIGURED",
      error:"شارژ کیف پول پس از اتصال درگاه پرداخت مجاز و تأیید پرداخت فعال می‌شود. هیچ مبلغی دریافت نشده است."
    });
  });

  router.post("/me/payments", requireDatabase, requireUser, async (req,res) => {
    const orderId = typeof req.body?.orderId === "string" ? req.body.orderId.trim() : "";
    if (!/^SUR-[A-F0-9]{10}$/.test(orderId)) {
      return res.status(400).json({ok:false,error:"شناسه سفارش معتبر نیست."});
    }
    let client;
    try {
      client=await pool.connect();
      await client.query("BEGIN");
      const orderResult=await client.query(
        `SELECT public_id, status, quoted_amount, quoted_currency
         FROM suraya_orders WHERE public_id=$1 AND customer_user_id=$2 FOR UPDATE`,[orderId,req.walletUserId]
      );
      if(!orderResult.rowCount){await client.query("ROLLBACK");return res.status(404).json({ok:false,error:"سفارش پیدا نشد."});}
      const order=orderResult.rows[0];
      if(order.status!=="accepted"||!order.quoted_amount||order.quoted_currency!=="IRR"){
        await client.query("ROLLBACK");
        return res.status(409).json({ok:false,error:"برای پرداخت، سفارش باید با پیشنهاد معتبر ریالی تأیید شده باشد."});
      }
      const amount=Number(order.quoted_amount);
      if(!Number.isSafeInteger(amount)||amount<=0){
        await client.query("ROLLBACK");
        return res.status(409).json({ok:false,error:"مبلغ سفارش باید عدد صحیح ریالی باشد."});
      }
      const account=await ensureUserWallet(client,req.walletUserId);
      const lockedAccount=await client.query("SELECT id,status FROM suraya_wallet_accounts WHERE id=$1 FOR UPDATE",[account.id]);
      if(!lockedAccount.rowCount||lockedAccount.rows[0].status!=="active"){await client.query("ROLLBACK");return res.status(423).json({ok:false,error:"کیف پول مسدود است."});}
      const prior=await client.query(
        "SELECT id,status FROM suraya_wallet_transactions WHERE idempotency_key=$1",
        [`order-payment:${orderId}`]
      );
      if(prior.rowCount){await client.query("ROLLBACK");return res.status(409).json({ok:false,error:"برای این سفارش قبلاً تراکنش پرداخت ثبت شده است."});}
      const balance=BigInt(await getBalance(client,account.id));
      if(balance<BigInt(amount)){await client.query("ROLLBACK");return res.status(409).json({ok:false,code:"INSUFFICIENT_FUNDS",error:"موجودی کیف پول کافی نیست."});}
      const platform=await client.query(
        `SELECT id FROM suraya_wallet_accounts
         WHERE owner_type='platform' AND owner_ref='main' AND account_type='platform_available' AND currency=$1
         FOR UPDATE`,[IRR]
      );
      if(!platform.rowCount){throw new Error("Platform wallet account is not initialized");}
      const tx=await client.query(
        `INSERT INTO suraya_wallet_transactions
          (idempotency_key,transaction_type,status,reference_type,reference_id,metadata)
         VALUES ($1,'customer_service_payment','pending','order',$2,$3::jsonb)
         RETURNING id`,
        [`order-payment:${orderId}`,orderId,JSON.stringify({userId:req.walletUserId})]
      );
      await client.query(
        `INSERT INTO suraya_wallet_entries(transaction_id,account_id,entry_type,amount_minor,currency)
         VALUES ($1,$2,'debit',$3,$4),($1,$5,'credit',$3,$4)`,
        [tx.rows[0].id,account.id,amount,IRR,platform.rows[0].id]
      );
      await client.query(
        "UPDATE suraya_wallet_transactions SET status='posted',posted_at=NOW() WHERE id=$1",
        [tx.rows[0].id]
      );
      await client.query(
        `UPDATE suraya_orders SET status='in_progress',updated_at=NOW()
         WHERE public_id=$1 AND status='accepted'`,[orderId]
      );
      await client.query(
        "INSERT INTO suraya_order_events(public_id,event_type,details) VALUES($1,'customer.wallet_payment_posted',$2::jsonb)",
        [orderId,JSON.stringify({amountMinor:String(amount),currency:IRR,transactionId:tx.rows[0].id})]
      );
      await client.query("COMMIT");
      return res.json({ok:true,message:"پرداخت از کیف پول ثبت شد.",transactionId:tx.rows[0].id});
    }catch(error){
      if(client) await client.query("ROLLBACK").catch(()=>{});
      console.error("Wallet order payment failed:",error.message);
      return res.status(500).json({ok:false,error:"پرداخت از کیف پول انجام نشد."});
    }finally{client?.release();}
  });

  router.get("/owner/summary", requireDatabase, requireOwner, async (_req,res) => {
    try {
      const result=await pool.query(
        `SELECT a.account_type,a.currency,
          COALESCE(SUM(CASE WHEN e.entry_type='credit' THEN e.amount_minor ELSE -e.amount_minor END),0)::text AS balance_minor
         FROM suraya_wallet_accounts a LEFT JOIN suraya_wallet_entries e ON e.account_id=a.id
         WHERE a.owner_type='platform' AND a.owner_ref='main'
         GROUP BY a.account_type,a.currency ORDER BY a.account_type`
      );
      const payouts=await pool.query(
        `SELECT id,amount_minor::text,currency,status,created_at,updated_at
         FROM suraya_wallet_payouts ORDER BY created_at DESC LIMIT 20`
      );
      return res.json({ok:true,wallets:result.rows,payouts:payouts.rows,
        payoutEnabled:false,notice:"برداشت بانکی تا اتصال ارائه‌دهنده تسویه و احراز مقصد بانکی غیرفعال است."});
    }catch(error){
      console.error("Owner wallet summary failed:",error.message);
      return res.status(500).json({ok:false,error:"دریافت گزارش کیف پول مالک انجام نشد."});
    }
  });

  router.post("/owner/withdrawals", requireDatabase, requireOwner, (_req,res) => {
    return res.status(503).json({
      ok:false,
      code:"PAYOUT_PROVIDER_NOT_CONFIGURED",
      error:"درخواست انتقال بانکی هنوز فعال نیست. ابتدا باید ارائه‌دهنده تسویه مجاز متصل و حساب مقصد در پنل رسمی آن احراز شود؛ موجودی کیف پول تغییری نکرده است."
    });
  });

  return router;
}
