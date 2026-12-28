import express from "express";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { readFile } from "node:fs/promises";
import { createOrderTrackingToken, hashOrderTrackingToken } from "./utils/order-tracking.js";
import { createWorldRouter } from "./world/world-api.js";
import { createAnaWalletRouter } from "./world/ana-wallet-api.js";
import { createSensoryRouter } from "./world/sensory-api.js";
import { createHealthRouter } from "./health/health-router.js";
import { createOperatorRouter } from "./routes/operator-api.js";
import { createOwnerRulesRouter } from "./routes/owner-rules-api.js";
import { createOwnerRecoveryRouter } from "./routes/owner-recovery-api.js";
import { createCreatorRouter } from "./routes/creator-api.js";
import { createContentEngine } from "./ai/content-engine.js";
import { buildCapabilities } from "./health/capabilities.js";
import { createAutonomousAgent } from "./ai/autonomous-agent.js";
import { createAgentRouter } from "./routes/agent-api.js";
import { createCustomerOrderRouter } from "./routes/customer-order-api.js";
import { startCitySimulationScheduler } from "./world/city-agent-runtime.js";
import { createGameInsightsRouter } from "./world/game-insights-api.js";
import { createResourceRouter } from "./world/resource-api.js";
import { listMaterialDefinitions } from "./world/resource-protocol.js";
import { validateCharacterProfile, characterProfileDefaults } from "./world/character-profile.js";
import { startShahparReviewScheduler } from "./world/shahpar-game-governance.js";

dotenv.config();

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT === undefined ? 10000 : Number(process.env.PORT);
const HOST = process.env.HOST || "0.0.0.0";

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "32kb" }));
app.use(express.urlencoded({ extended: false, limit: "32kb" }));

const services = {
  social_content: { title: "بسته محتوای شبکه‌های اجتماعی", price: null, billing: "quote", description: "ایده‌پردازی، کپشن، هشتگ، دعوت به اقدام و تقویم انتشار متناسب با مخاطب." },
  business_content: { title: "محتوای معرفی و تبلیغات کسب‌وکار", price: null, billing: "quote", description: "متن معرفی برند، پیام تبلیغاتی، پیشنهاد فروش و متن بروشور یا کاتالوگ." },
  product_descriptions: { title: "توضیحات حرفه‌ای محصولات فروشگاه", price: null, billing: "quote", description: "عنوان، مزایا، مشخصات، پرسش‌های متداول و متن فروش برای محصولات." },
  social_monthly: { title: "مدیریت ماهانه محتوای شبکه اجتماعی", price: null, billing: "quote", description: "تقویم محتوایی، طراحی و آماده‌سازی پست و گزارش ماهانه؛ انتشار فقط با دسترسی و تأیید مشتری." },
  subscription_ops: { title: "راه‌اندازی و مدیریت عملیات اشتراک", price: null, billing: "quote", description: "طراحی پلن‌ها، پیگیری تمدیدها و گزارش اشتراک؛ بدون دریافت رمز عبور یا انجام پرداخت از طرف مشتری." },
  store_launch: { title: "راه‌اندازی محتوایی فروشگاه آنلاین", price: null, billing: "quote", description: "ساختار دسته‌بندی، محتوای صفحات کلیدی و بسته اولیه توضیحات محصول." },
  short_video: { title: "سناریو و تدوین ویدئوی کوتاه", price: null, billing: "quote", description: "سناریوی ریلز و شورت، زیرنویس، ساختار تدوین و نسخه مناسب شبکه‌های اجتماعی؛ فایل نهایی طبق امکانات و توافق." },
  graphic_design: { title: "طراحی پست، استوری و بنر تبلیغاتی", price: null, billing: "quote", description: "طراحی گرافیک متناسب با هویت بصری و ابعاد پلتفرم‌های اجتماعی." },
  logo_brand: { title: "طراحی هویت بصری و راهنمای برند", price: null, billing: "quote", description: "جهت هنری، پالت رنگ، تایپوگرافی و اقلام پایه برند؛ دامنه تحویل در پیش‌فاکتور مشخص می‌شود." },
  website_landing: { title: "طراحی صفحه فرود و وب‌سایت معرفی", price: null, billing: "quote", description: "ساختار صفحات، متن، طراحی واکنش‌گرا و فرم دریافت سرنخ؛ میزبانی و دامنه جداگانه محاسبه می‌شود." },
  seo_content: { title: "سئوی محتوایی و مقاله وبلاگ", price: null, billing: "quote", description: "تحقیق کلیدواژه، ساختار مقاله، عنوان و توضیحات متا و محتوای خوانا؛ بدون تضمین رتبه." },
  translation_localization: { title: "ترجمه و بومی‌سازی فارسی و انگلیسی", price: null, billing: "quote", description: "ترجمه و بازنویسی متن وب‌سایت، محصول، رزومه و محتوای بازاریابی با بازبینی انسانی." },
  cv_linkedin: { title: "رزومه، پروفایل لینکدین و نامه معرفی", price: null, billing: "quote", description: "بازنویسی رزومه، خلاصه حرفه‌ای، پروفایل لینکدین و نامه درخواست شغل بر اساس سوابق واقعی." },
  presentation: { title: "طراحی ارائه و پروپوزال حرفه‌ای", price: null, billing: "quote", description: "ساختاردهی محتوا، اسلایدهای ارائه، معرفی محصول و پروپوزال تجاری." },
  chatbot_faq: { title: "طراحی دستیار پاسخ‌گوی پرسش‌های متداول", price: null, billing: "quote", description: "طراحی دانش‌نامه، سناریوهای پاسخ و نمونه اولیه دستیار؛ اتصال به سرویس‌ها پس از بررسی فنی و امنیتی." },
  workflow_automation: { title: "طراحی گردش‌کار و اتوماسیون اداری", price: null, billing: "quote", description: "تحلیل کارهای تکراری، طراحی گردش‌کار و نمونه اولیه اتوماسیون با ابزارهای در دسترس مشتری." },
  research_report: { title: "تحقیق بازار و گزارش رقبا", price: null, billing: "quote", description: "بررسی منابع عمومی، مقایسه رقبا، تحلیل فرصت‌ها و ارائه گزارش مستند؛ بدون ادعای داده محرمانه." },
  spreadsheet_cleanup: { title: "پاک‌سازی و سامان‌دهی فایل‌های اکسل", price: null, billing: "quote", description: "یکپارچه‌سازی، پاک‌سازی داده، فرمول‌ها، گزارش و داشبورد ساده با فایل‌های مجاز مشتری." },
  document_formatting: { title: "تایپ، ویرایش و صفحه‌آرایی اسناد", price: null, billing: "quote", description: "ویرایش نگارشی، قالب‌بندی اسناد، فهرست، جدول و آماده‌سازی فایل نهایی." },
  ai_training: { title: "آموزش کاربردی هوش مصنوعی برای کسب‌وکار", price: null, billing: "quote", description: "آموزش پرامپت‌نویسی، تولید محتوا و طراحی فرایندهای امن و کاربردی متناسب با نیاز تیم." },
  local_business_profile: { title: "بهینه‌سازی حضور آنلاین کسب‌وکار محلی", price: null, billing: "quote", description: "متن معرفی، خدمات، پرسش‌های متداول و برنامه محتوایی برای دیده‌شدن بهتر کسب‌وکار محلی." },
  repair_assessment: { title: "تعمیرسنج | بررسی اولیه و درخواست برآورد تعمیر موبایل و تبلت", price: null, billing: "quote", description: "ثبت علائم خرابی، دریافت راهنمای اولیه و درخواست بررسی و برآورد هزینه از تعمیرکار؛ بدون پذیرش خودکار سفارش یا دریافت وجه." }
};

const contentEngine = createContentEngine();

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000
    })
  : null;

const autonomousAgent = createAutonomousAgent({ pool });

let databaseReady = false;
let databaseError = "DATABASE_URL is not configured";
let worldDatabaseReady = false;
const requestBuckets = new Map();

function currentCapabilities() {
  return buildCapabilities({
    databaseReady,
    worldDatabaseReady,
    contentEngineReady: contentEngine.isConfigured(),
    operatorTokenConfigured: Boolean(process.env.SURAYA_OPERATOR_TOKEN),
    autonomousAgentConfigured: autonomousAgent.isConfigured()
  });
}

async function initializeDatabase() {
  if (!pool) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS suraya_orders (
        id BIGSERIAL PRIMARY KEY,
        public_id TEXT UNIQUE NOT NULL,
        customer_name VARCHAR(120) NOT NULL,
        customer_email VARCHAR(254),
        service_code VARCHAR(60) NOT NULL,
        service_title VARCHAR(160) NOT NULL,
        details TEXT NOT NULL DEFAULT '',
        status VARCHAR(24) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(await readFile(path.join(__dirname, "migrations", "002_revenue_operations.sql"), "utf8"));
    await pool.query(await readFile(path.join(__dirname, "migrations", "004_autonomous_agent.sql"), "utf8"));
    await pool.query(await readFile(path.join(__dirname, "migrations", "005_customer_tracking.sql"), "utf8"));
    await pool.query(await readFile(path.join(__dirname, "migrations", "006_customer_delivery.sql"), "utf8"));
    databaseReady = true;
    databaseError = "";
    console.log("Suraya order database ready");

    try {
      const worldMigration = await readFile(path.join(__dirname, "migrations", "001_world_foundation.sql"), "utf8");
      await pool.query(worldMigration);
      const worldExpansion = await readFile(path.join(__dirname, "migrations", "002_world_expansion.sql"), "utf8");
      await pool.query(worldExpansion);
      const worldDistricts = await readFile(path.join(__dirname, "migrations", "003_tabriz_municipal_districts.sql"), "utf8");
      await pool.query(worldDistricts);
      const worldNeighborhoods = await readFile(path.join(__dirname, "migrations", "004_tabriz_neighborhood_hierarchy.sql"), "utf8");
      await pool.query(worldNeighborhoods);
      const extendedNeighborhoods = await readFile(path.join(__dirname, "migrations", "005_tabriz_neighborhoods_districts_02_10.sql"), "utf8");
      await pool.query(extendedNeighborhoods);
      const geographicPoints = await readFile(path.join(__dirname, "migrations", "006_tabriz_geographic_reference_points.sql"), "utf8");
      await pool.query(geographicPoints);
      const geoJsonGeometry = await readFile(path.join(__dirname, "migrations", "007_world_geojson_geometry.sql"), "utf8");
      await pool.query(geoJsonGeometry);
      const worldSystems = await readFile(path.join(__dirname, "migrations", "008_world_systems_catalog.sql"), "utf8");
      await pool.query(worldSystems);
      const worldDataSources = await readFile(path.join(__dirname, "migrations", "009_world_data_sources_registry.sql"), "utf8");
      await pool.query(worldDataSources);
      const worldAgents = await readFile(path.join(__dirname, "migrations", "010_world_agent_catalog_permissions.sql"), "utf8");
      await pool.query(worldAgents);
      const worldScenarios = await readFile(path.join(__dirname, "migrations", "011_world_simulation_scenarios.sql"), "utf8");
      await pool.query(worldScenarios);
      const worldParticipation = await readFile(path.join(__dirname, "migrations", "012_world_citizen_participation_ledger.sql"), "utf8");
      await pool.query(worldParticipation);
      const worldIdentity = await readFile(path.join(__dirname, "migrations", "013_world_self_controlled_identity.sql"), "utf8");
      await pool.query(worldIdentity);
      const worldIdentityRevocation = await readFile(path.join(__dirname, "migrations", "014_world_identity_revocation.sql"), "utf8");
      await pool.query(worldIdentityRevocation);
      const worldGameFoundation = await readFile(path.join(__dirname, "migrations", "015_world_citizen_game_foundation.sql"), "utf8");
      await pool.query(worldGameFoundation);
      const worldGameOnline = await readFile(path.join(__dirname, "migrations", "016_world_game_online_presence_chat.sql"), "utf8");
      await pool.query(worldGameOnline);
      const worldHomesteads = await readFile(path.join(__dirname, "migrations", "017_world_persistent_homesteads.sql"), "utf8");
      await pool.query(worldHomesteads);
      const eastAzerbaijanAtlas = await readFile(path.join(__dirname, "migrations", "018_east_azerbaijan_province_atlas.sql"), "utf8");
      await pool.query(eastAzerbaijanAtlas);
      const cityResidents = await readFile(path.join(__dirname, "migrations", "019_city_residents_industry_simulation.sql"), "utf8");
      await pool.query(cityResidents);
      const provincialLife = await readFile(path.join(__dirname, "migrations", "020_provincial_life_travel_network.sql"), "utf8");
      await pool.query(provincialLife);
      const countySeatReferencePoints = await readFile(path.join(__dirname, "migrations", "021_east_azerbaijan_county_seat_reference_points.sql"), "utf8");
      await pool.query(countySeatReferencePoints);
      const realTimeWorkshop = await readFile(path.join(__dirname, "migrations", "022_real_time_workshop_tools_business.sql"), "utf8");
      await pool.query(realTimeWorkshop);
      const gameInsights = await readFile(path.join(__dirname, "migrations", "023_game_insights_consent.sql"), "utf8");
      await pool.query(gameInsights);
      const usefulWorkProtocol = await readFile(path.join(__dirname, "migrations", "024_world_useful_work_resource_protocol.sql"), "utf8");
      await pool.query(usefulWorkProtocol);
      const characterProfileStudio = await readFile(path.join(__dirname, "migrations", "025_world_character_profile_studio.sql"), "utf8");
      await pool.query(characterProfileStudio);
      const sensoryNatureFoundation = await readFile(path.join(__dirname, "migrations", "026_world_sensory_nature_foundation.sql"), "utf8");
      await pool.query(sensoryNatureFoundation);
      const shahparGameGovernance = await readFile(path.join(__dirname, "migrations", "027_shahpar_central_game_governance.sql"), "utf8");
      await pool.query(shahparGameGovernance);
      const verifiedContactAccounts = await readFile(path.join(__dirname, "migrations", "028_world_verified_contact_accounts.sql"), "utf8");
      await pool.query(verifiedContactAccounts);
      const careerSkillMissions = await readFile(path.join(__dirname, "migrations", "029_career_skill_learning_missions.sql"), "utf8");
      await pool.query(careerSkillMissions);
      const ownerGovernedRules = await readFile(path.join(__dirname, "migrations", "030_owner_governed_world_rules.sql"), "utf8");
      await pool.query(ownerGovernedRules);
      const initialWorldRuleBaselines = await readFile(path.join(__dirname, "migrations", "031_initial_world_rule_baselines.sql"), "utf8");
      await pool.query(initialWorldRuleBaselines);
      const activateInitialWorldRuleBaselines = await readFile(path.join(__dirname, "migrations", "032_activate_initial_world_rule_baselines.sql"), "utf8");
      await pool.query(activateInitialWorldRuleBaselines);
      const ownerKeyRecovery = await readFile(path.join(__dirname, "migrations", "033_owner_key_recovery.sql"), "utf8");
      await pool.query(ownerKeyRecovery);
      const realValueReadinessFoundation = await readFile(path.join(__dirname, "migrations", "034_real_value_readiness_foundation.sql"), "utf8");
      await pool.query(realValueReadinessFoundation);
      const anaWalletLedger = await readFile(path.join(__dirname, "migrations", "035_ana_wallet_ledger_foundation.sql"), "utf8");
      await pool.query(anaWalletLedger);
      for (const material of listMaterialDefinitions()) {
        const { code, name, family, algorithmVersion, specificationHash, ...specification } = material;
        await pool.query(
          `INSERT INTO world_material_definitions
            (material_code, display_name, material_family, specification, specification_hash, algorithm_version)
           VALUES ($1,$2,$3,$4::jsonb,$5,$6)
           ON CONFLICT (material_code) DO UPDATE SET
             display_name=EXCLUDED.display_name, material_family=EXCLUDED.material_family,
             specification=EXCLUDED.specification, specification_hash=EXCLUDED.specification_hash,
             algorithm_version=EXCLUDED.algorithm_version, updated_at=NOW()`,
          [code, name, family, JSON.stringify(specification), specificationHash, algorithmVersion]
        );
      }
      worldDatabaseReady = true;
      console.log("Suraya digital world schema ready");
    } catch (worldError) {
      worldDatabaseReady = false;
      console.error("Suraya digital world initialization failed:", worldError.message);
    }
  } catch (error) {
    databaseReady = false;
    databaseError = error.message;
    console.error("Suraya database initialization failed:", error.message);
  }
}

function rateLimit(req, res, next) {
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || "unknown";
  const bucket = requestBuckets.get(key) || { start: now, count: 0 };
  if (now - bucket.start > 10 * 60 * 1000) {
    bucket.start = now;
    bucket.count = 0;
  }
  bucket.count += 1;
  requestBuckets.set(key, bucket);
  if (requestBuckets.size > 5000) {
    for (const [ip, value] of requestBuckets) {
      if (now - value.start > 10 * 60 * 1000) requestBuckets.delete(ip);
    }
  }
  if (bucket.count > 8) {
    return res.status(429).json({ ok: false, error: "تعداد درخواست‌ها زیاد است؛ چند دقیقه دیگر دوباره تلاش کنید." });
  }
  next();
}

app.use(createHealthRouter({
  isDatabaseReady: () => databaseReady,
  isWorldDatabaseReady: () => worldDatabaseReady
}));

app.get("/api/status", (_req, res) => {
  res.status(databaseReady ? 200 : 503).json({
    status: databaseReady ? "ready" : "degraded",
    service: "Suraya",
    version: "1.1.0",
    orderIntake: databaseReady,
    capabilities: currentCapabilities(),
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

app.get("/api/capabilities", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, service: "Suraya", capabilities: currentCapabilities() });
});

app.use("/api/world/v1", createWorldRouter({ pool, isDatabaseReady: () => worldDatabaseReady, rateLimit }));
app.use("/api/world/v1/wallet", createAnaWalletRouter({ pool, isDatabaseReady: () => worldDatabaseReady, rateLimit }));
app.use("/api/world/v1/insights", createGameInsightsRouter({ pool, isDatabaseReady: () => worldDatabaseReady }));
app.use("/api/world/v1/resources", createResourceRouter({ isDatabaseReady: () => worldDatabaseReady }));
app.use("/api/world/v1/sensory", createSensoryRouter({ pool, isDatabaseReady: () => worldDatabaseReady }));
app.use("/api/owner/recovery", createOwnerRecoveryRouter({ pool, rateLimit }));
app.use("/api/operator/v1", createOperatorRouter({ pool, getToken: () => process.env.SURAYA_OPERATOR_TOKEN, getOwnerToken: () => process.env.SURAYA_OWNER_TOKEN }));
app.use("/api/owner/v1", createOwnerRulesRouter({ pool, getOwnerToken: () => process.env.SURAYA_OWNER_TOKEN }));
app.use("/api/order", createCustomerOrderRouter({ pool, isDatabaseReady: () => databaseReady }));
app.use("/api/creator/v1", createCreatorRouter({ engine: contentEngine, rateLimit }));
app.use("/api/agent/v1", createAgentRouter({ agent: autonomousAgent, getToken: () => process.env.SURAYA_OPERATOR_TOKEN }));

app.get("/api/services", (_req, res) => {
  res.json({ ok: true, services });
});

app.get("/api/order/track/:token", async (req, res) => {
  const token = typeof req.params.token === "string" ? req.params.token : "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return res.status(404).json({ ok: false, error: "کد پیگیری معتبر نیست یا سفارشی پیدا نشد." });
  if (!databaseReady || !pool) return res.status(503).json({ ok: false, error: "سامانه پیگیری موقتاً در دسترس نیست." });
  try {
    const tokenHash = hashOrderTrackingToken(token);
    const result = await pool.query(
      `SELECT public_id, service_title, status, quoted_amount, quoted_currency, created_at, updated_at, delivered_at, delivery_note, delivery_url
       FROM suraya_orders WHERE tracking_token_hash = $1 LIMIT 1`,
      [tokenHash]
    );
    if (!result.rowCount) return res.status(404).json({ ok: false, error: "کد پیگیری معتبر نیست یا سفارشی پیدا نشد." });
    return res.set("Cache-Control", "no-store").json({ ok: true, order: result.rows[0] });
  } catch (error) {
    console.error("Customer order tracking failed:", error.message);
    return res.status(500).json({ ok: false, error: "دریافت وضعیت سفارش ناموفق بود." });
  }
});

app.post("/api/order", rateLimit, async (req, res) => {
  if (!databaseReady || !pool) {
    return res.status(503).json({
      ok: false,
      error: "ثبت سفارش هنوز فعال نشده است. پایگاه داده پایدار باید توسط مدیر سامانه متصل شود."
    });
  }

  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const serviceCode = typeof req.body?.service === "string" ? req.body.service : "";
  const details = typeof req.body?.details === "string" ? req.body.details.trim() : "";

  if (name.length < 2 || name.length > 120) {
    return res.status(400).json({ ok: false, error: "نام باید بین ۲ تا ۱۲۰ نویسه باشد." });
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return res.status(400).json({ ok: false, error: "نشانی ایمیل معتبر نیست." });
  }
  if (!Object.hasOwn(services, serviceCode)) {
    return res.status(400).json({ ok: false, error: "خدمت انتخاب‌شده معتبر نیست." });
  }
  if (details.length > 4000) {
    return res.status(400).json({ ok: false, error: "توضیحات نباید بیشتر از ۴۰۰۰ نویسه باشد." });
  }

  const service = services[serviceCode];
  const trackingToken = createOrderTrackingToken();
  const trackingTokenHash = hashOrderTrackingToken(trackingToken);
  try {
    const inserted = await pool.query(
      `INSERT INTO suraya_orders
        (public_id, customer_name, customer_email, service_code, service_title, details, tracking_token_hash)
       VALUES ('SUR-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 10)),
        $1, $2, $3, $4, $5, $6)
       RETURNING public_id, created_at`,
      [name, email || null, serviceCode, service.title, details, trackingTokenHash]
    );
    return res.status(201).json({
      ok: true,
      orderId: inserted.rows[0].public_id,
      trackingToken,
      trackingUrl: "/track.html",
      createdAt: inserted.rows[0].created_at,
      message: "درخواست شما با موفقیت در سامانه ثبت شد. کد پیگیری محرمانه را نگه دارید."
    });
  } catch (error) {
    console.error("Order persistence failed:", error.message);
    return res.status(500).json({ ok: false, error: "ثبت درخواست با خطا روبه‌رو شد؛ لطفاً بعداً تلاش کنید." });
  }
});

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((_req, res) => {
  res.status(404).json({ ok: false, error: "Not found" });
});

let stopAutonomousAgent = () => {};
let stopCitySimulation = () => {};
let stopShahparReview = () => {};
await initializeDatabase();
if (databaseReady) stopAutonomousAgent = await autonomousAgent.start();
if (worldDatabaseReady) stopCitySimulation = startCitySimulationScheduler({ pool, isReady: () => worldDatabaseReady });
if (worldDatabaseReady) stopShahparReview = startShahparReviewScheduler({ pool, isReady: () => worldDatabaseReady });
const server = app.listen(PORT, HOST, () => {
  console.log(`Suraya listening on ${HOST}:${server.address().port}`);
});

function shutdown(signal) {
  console.log(signal + " received; closing Suraya services");
  stopAutonomousAgent();
  stopCitySimulation();
  stopShahparReview();
  server.close(async () => {
    try { if (pool) await pool.end(); } catch (error) {
      console.error("Database shutdown failed:", error.message);
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

if (pool) {
  pool.on("error", (error) => {
    databaseReady = false;
    worldDatabaseReady = false;
    databaseError = error.message;
    console.error("Database pool error:", error.message);
  });
}
