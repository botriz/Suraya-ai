import express from "express";
import nodemailer from "nodemailer";
import { createHash, createHmac, createPublicKey, randomBytes, randomInt, randomUUID, timingSafeEqual, verify as verifySignature } from "node:crypto";
import { describeWorldTime } from "./world-simulation.js";
import { listSimulationModels, previewScenario } from "./simulation-engine.js";
import { reputationPolicySummary } from "./reputation-policy.js";
import { progressionFor } from "./game-progression.js";
import { validateCharacterProfile, characterProfileDefaults } from "./character-profile.js";
import { listCareerPathways, previousCareerSkillActivity } from "./career-pathways.js";
import { evaluateMissionEvidence, applyShahparMissionDecision, SHAHPAR_GAME_POLICY_VERSION } from "./shahpar-game-governance.js";

const manifest = {
  world: "Suraya", apiVersion: "v1", worldVersion: "0.36.0", stage: "expansion",
  locale: { default: "azb-Arab", available: ["azb-Arab", "fa-IR", "en"] },
  officialLanguage: { name: "Azerbaijani Turkic", dialect: "Tabrizi", script: "Persian" },
  firstPlannedCity: { name: "Tabriz", status: "foundation" },
  simulationLayers: ["nature", "sensory-nature", "olfaction", "gustation", "touch", "material-characterization", "time", "geography", "environment", "cities", "heritage", "water", "municipal-districts", "neighborhoods", "counties", "county-seats", "province-atlas", "entity-hierarchy", "city-systems", "mobility", "public-services", "culture", "economy", "intelligent-entities", "agent-permissions", "simulation-scenarios", "simulation-engine", "citizens", "participation", "reputation", "self-controlled-identity", "identity-revocation", "city-life", "characters", "city-activities", "game-progression", "real-time-crafting", "tool-inventory", "virtual-businesses", "simulated-residents", "virtual-industry", "central-city-simulation", "provincial-travel", "regional-presence", "county-service-hubs", "regional-citizens", "three-dimensional-city", "third-person-exploration", "mobile-game-controls", "online-player-presence", "city-chat"],
  activation: {
    publicReadApi: true, worldExplorer: true, publicRegions: true, publicEntities: true,
    municipalDistricts: true, neighborhoods: true, entityHierarchy: true, entityDetails: true, citySystemsCatalog: true, worldMetrics: true, sourceRegistry: true, dataProvenance: true, unverifiedSourcesNotApproved: true, agentCatalog: true, agentRuntime: false, agentExecution: false, agentWriteAccess: false, agentPrivateDataAccess: false, scenarioCatalog: true, scenarioPreviewEngine: true, scenarioRuns: false, liveSimulationData: false, externalScenarioEffects: false, systemOperations: false, liveCityData: false, neighborhoodCoverage: "districts-01-to-10-curated", provinceCountyCoverage: "east-azerbaijan-23-curated-initial", provinceCountyGeometry: false, geographicReferencePoints: true, countySeatReferencePoints: true, countySeatReferencePointCount: 23, geoJsonEntityGeometry: true, municipalBoundaryGeometry: false, simulationClock: true, environmentCatalog: true, visitorAccounts: false,
    citizenRegistry: true, citizenPseudonymousProfiles: true, citizenSelfRegistration: true,
    selfControlledIdentity: true, identityProofOfPossession: true, privateKeyServerStorage: false, realWorldIdentityVerification: false, identityRecovery: true, identityRevocation: true,
    participationPublicFeed: true, contributionModeration: true, reputationPoints: true, reputationScoringPolicy: true, humanReviewForReputation: true,
    financialValue: false, virtualLedger: true, anaWallet: true, anaTransfers: true, anaRewardsIssuance: false, rialDeposits: false, rialWithdrawals: false, externalCrypto: false, tokenIssuance: false, realPayments: false,
    characters: true, characterProfileStudio: true, persistentCharacterAppearance: true, publicProfileOptIn: true, cityActivityCatalog: true, reviewedGameProgression: true, gameActivityHumanReview: false, gameActivityAutomaticScoring: true, gameGovernanceEngine: "shahpar-central-ai", gameGovernancePolicy: "shahpar-game-governance-v1", gamePerksVirtualOnly: true, threeDimensionalCity: true, playableCityPrototype: true, humanProportionedAvatarRig: true, articulatedCharacterActions: ["walk","run","jump","sit","lie","sleep","climb","wave","cheer"], customizableTouchAndKeyboardControls: true, immersiveFullScreen: true, realTimeTehranClock: true, playerLifeHub: true, missionSubmissionFromLifeHub: true, persistentHomesteadCatalog: true, realTimeMultiplayer: false, onlinePlayerPresence: true, cityChat: true, proximityChat: false, presenceTransport: "http-polling", persistentWorldBuilding: true, personalHomesteads: true, realTimeWorkshopCrafting: true, persistentToolInventory: true, virtualBusinessCreation: true, virtualBusinessRevenue: false, paidTimeAcceleration: false, virtualAssetTransferability: false, liveEconomy: false, simulatedResidents: true, virtualIndustry: true, citySimulationRuntime: true, provincialTravel: true, regionalPresence: true, countyServiceHubs: true, virtualResidentCount: 138, sensoryNatureHabitats: true, sensoryProtocol: "SSP-0.1", sensoryGenomeSchema: "S-Genome-0.1", sensoryPublicCatalog: true, sensorySampleSubmission: false, physicalSensorsConnected: false, sensoryDataVerification: "human-review-required", sensoryFinancialValue: false, sensoryTokenIssuance: false, realWorldControl: false, autonomousActions: false
  }
};

const publicError = (res, error, message) => {
  console.error("World API query failed:", error.message);
  return res.status(503).json({ ok: false, error: message });
};

export function createWorldRouter({ pool, isDatabaseReady, rateLimit, env = process.env, fetchImpl = globalThis.fetch }) {
  const router = express.Router();
  const ready = () => Boolean(pool && isDatabaseReady());
  const unavailable = (res) => res.status(503).json({ ok: false, error: "پایگاه دادهٔ جهان هنوز آماده نیست." });
  const noRateLimit = (_req, _res, next) => next();
  const identityRateLimit = typeof rateLimit === "function" ? rateLimit : noRateLimit;
  const gameChatWindows = new Map();
  const gameReadWindows = new Map();
  function allowGameRead(req,res) {
    const now=Date.now(),key=req.ip||req.socket.remoteAddress||"unknown";
    const bucket=gameReadWindows.get(key)||{start:now,count:0};
    if(now-bucket.start>60000){bucket.start=now;bucket.count=0;}
    bucket.count++;gameReadWindows.set(key,bucket);
    if(gameReadWindows.size>5000)for(const [ip,value] of gameReadWindows)if(now-value.start>120000)gameReadWindows.delete(ip);
    if(bucket.count>60){res.status(429).json({ok:false,error:"درخواست‌های بازی بیش از حد است؛ کمی بعد دوباره تلاش کنید."});return false;}
    return true;
  }
  async function resolveGameSession(req) {
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(String(req.get("authorization") || ""));
    if (!match) return null;
    const sessionHash = createHash("sha256").update(match[1]).digest("hex");
    const result = await pool.query("SELECT session.session_id, session.citizen_id, citizen.public_id, citizen.public_alias, character.character_name, character.archetype, character.level FROM world_game_sessions session JOIN world_citizens citizen ON citizen.citizen_id=session.citizen_id JOIN world_game_characters character ON character.citizen_id=citizen.citizen_id WHERE session.session_hash=$1 AND session.revoked_at IS NULL AND session.expires_at>NOW() AND citizen.account_status='active' LIMIT 1", [sessionHash]);
    return result.rows[0] || null;
  }

  function decodeBase64Url(value, maxBytes) {
    if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
    const decoded = Buffer.from(value, "base64url");
    if (!decoded.length || decoded.length > maxBytes || decoded.toString("base64url") !== value) return null;
    return decoded;
  }

  function parseEd25519PublicKey(encoded) {
    const der = decodeBase64Url(encoded, 512);
    if (!der) return null;
    try {
      const key = createPublicKey({ key: der, format: "der", type: "spki" });
      if (key.asymmetricKeyType !== "ed25519") return null;
      const canonical = key.export({ format: "der", type: "spki" });
      return { key, der: canonical, encoded: canonical.toString("base64url"),
        fingerprint: createHash("sha256").update(canonical).digest("hex") };
    } catch { return null; }
  }

  function identityProofMessage(challengeBytes, purpose, payload) {
    const canonical = JSON.stringify({ protocol: "SURAYA-ID-V1", purpose, payload });
    const digest = createHash("sha256").update(canonical).digest();
    return Buffer.concat([Buffer.from("SURAYA-ID-V1\\0"), challengeBytes, digest]);
  }

  function validChallengeInput(challenge, signature) {
    const challengeBytes = decodeBase64Url(challenge, 32);
    const signatureBytes = decodeBase64Url(signature, 64);
    if (!challengeBytes || challengeBytes.length !== 32 || !signatureBytes || signatureBytes.length !== 64) return null;
    return { challengeBytes, signatureBytes, challengeHash: createHash("sha256").update(challengeBytes).digest("hex") };
  }

  async function appendIdentityAudit(client, eventType, citizenId, payload) {
    const head = await client.query("SELECT last_event_hash FROM world_participation_chain WHERE chain_id=1 FOR UPDATE");
    if (!head.rowCount) throw new Error("Participation audit chain is not initialized");
    const previousHash = head.rows[0].last_event_hash;
    const canonical = JSON.stringify({ eventType, actorType: "citizen-key", actorRef: "self-controlled-key",
      citizenId, contributionId: null, payload, previousHash });
    const eventHash = createHash("sha256").update(canonical).digest("hex");
    const inserted = await client.query(
      `INSERT INTO world_participation_events
        (event_type, actor_type, actor_ref, citizen_id, payload, canonical_payload, previous_hash, event_hash)
       VALUES ($1,'citizen-key','self-controlled-key',$2,$3::jsonb,$4,$5,$6)
       RETURNING event_id`,
      [eventType, citizenId, JSON.stringify(payload), canonical, previousHash, eventHash]
    );
    await client.query("UPDATE world_participation_chain SET last_event_id=$1,last_event_hash=$2,updated_at=NOW() WHERE chain_id=1",
      [inserted.rows[0].event_id, eventHash]);
    return { eventId: inserted.rows[0].event_id, eventHash, previousHash };
  }


  router.get("/status", (_req, res) => {
    res.set("Cache-Control", "no-store").status(200).json({
      ok: true, world: "Suraya", apiVersion: "v1", worldVersion: manifest.worldVersion,
      stage: "expansion", storage: ready() ? "ready" : "unavailable",
      writable: false, timestamp: new Date().toISOString()
    });
  });
  router.get("/manifest", (_req, res) => res.set("Cache-Control", "public, max-age=60").json({ ok: true, manifest }));

  router.get("/regions", async (_req, res) => {
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT child.slug, child.display_name, child.region_type, child.parent_region_id,
                parent.slug AS parent_slug, parent.display_name AS parent_name, child.metadata, child.updated_at
         FROM world_regions child LEFT JOIN world_regions parent ON parent.region_id=child.parent_region_id
         WHERE child.lifecycle_status='published'
         ORDER BY CASE child.region_type WHEN 'country' THEN 1 WHEN 'province' THEN 2 WHEN 'county' THEN 3 WHEN 'city' THEN 4 ELSE 5 END, child.display_name`
      );
      return res.set("Cache-Control", "public, max-age=60").json({ ok: true, regions: result.rows });
    } catch (error) { return publicError(res, error, "دریافت مناطق جهان ممکن نشد."); }
  });

  router.get("/regions/:slug", async (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!/^[a-z0-9-]{1,100}$/.test(slug)) return res.status(400).json({ ok: false, error: "شناسهٔ منطقه معتبر نیست." });
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT child.slug, child.display_name, child.region_type, child.parent_region_id,
                parent.slug AS parent_slug, parent.display_name AS parent_name, child.metadata, child.updated_at
         FROM world_regions child LEFT JOIN world_regions parent ON parent.region_id=child.parent_region_id
         WHERE child.slug=$1 AND child.lifecycle_status='published' LIMIT 1`, [slug]
      );
      if (!result.rowCount) return res.status(404).json({ ok: false, error: "منطقه پیدا نشد." });
      return res.json({ ok: true, region: result.rows[0] });
    } catch (error) { return publicError(res, error, "دریافت منطقه ممکن نشد."); }
  });

  router.get("/entities", async (req, res) => {
    if (!ready()) return unavailable(res);
    const type = typeof req.query.type === "string" ? req.query.type.trim() : "";
    const region = typeof req.query.region === "string" ? req.query.region.trim().toLowerCase() : "";
    const parent = typeof req.query.parent === "string" ? req.query.parent.trim().toLowerCase() : "";
    const allowedTypes = new Set(["city_hub","landmark","nature","water","district","neighborhood","portal","habitat","building"]);
    if (type && !allowedTypes.has(type)) return res.status(400).json({ ok: false, error: "نوع موجودیت معتبر نیست." });
    if (region && !/^[a-z0-9-]{1,100}$/.test(region)) return res.status(400).json({ ok: false, error: "شناسهٔ منطقه معتبر نیست." });
    if (parent && !/^[a-z0-9-]{1,120}$/.test(parent)) return res.status(400).json({ ok: false, error: "شناسهٔ موجودیت والد معتبر نیست." });
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 30, 1), 250);
    try {
      const result = await pool.query(
        `SELECT entity.slug, entity.display_name, entity.entity_type, region.slug AS region_slug,
                region.display_name AS region_name, entity.summary, entity.position, entity.geometry, entity.metadata, entity.updated_at,
                parent.slug AS parent_slug, parent.display_name AS parent_name
         FROM world_entities entity LEFT JOIN world_regions region ON region.region_id=entity.region_id
         LEFT JOIN world_entities parent ON parent.entity_id=entity.parent_entity_id AND parent.lifecycle_status='published'
         WHERE entity.lifecycle_status='published'
           AND ($1::text='' OR entity.entity_type=$1)
           AND ($2::text='' OR region.slug=$2)
           AND ($3::text='' OR parent.slug=$3)
         ORDER BY entity.entity_type, entity.display_name LIMIT $4`, [type, region, parent, limit]
      );
      return res.set("Cache-Control", "public, max-age=60").json({ ok: true, entities: result.rows, count: result.rowCount });
    } catch (error) { return publicError(res, error, "دریافت موجودیت‌های جهان ممکن نشد."); }
  });

  router.get("/entities/:slug", async (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!/^[a-z0-9-]{1,120}$/.test(slug)) return res.status(400).json({ ok: false, error: "شناسهٔ موجودیت معتبر نیست." });
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        "SELECT entity.slug, entity.display_name, entity.entity_type, entity.summary, entity.position, " +
        "entity.metadata, entity.geometry, entity.updated_at, region.slug AS region_slug, region.display_name AS region_name, " +
        "parent.slug AS parent_slug, parent.display_name AS parent_name " +
        "FROM world_entities entity LEFT JOIN world_regions region ON region.region_id=entity.region_id " +
        "LEFT JOIN world_entities parent ON parent.entity_id=entity.parent_entity_id AND parent.lifecycle_status='published' " +
        "WHERE entity.slug=$1 AND entity.lifecycle_status='published' LIMIT 1", [slug]
      );
      if (!result.rowCount) return res.status(404).json({ ok: false, error: "موجودیت منتشرشده پیدا نشد." });
      return res.set("Cache-Control", "public, max-age=60").json({ ok: true, entity: result.rows[0] });
    } catch (error) { return publicError(res, error, "دریافت جزئیات موجودیت ممکن نشد."); }
  });

  router.get("/systems", async (_req, res) => {
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT slug, display_name, domain, summary, maturity_status, data_status,
                permission_mode, metadata, sort_order, updated_at
         FROM world_systems WHERE is_public=TRUE
         ORDER BY sort_order, display_name`
      );
      const systems = result.rows;
      return res.set("Cache-Control", "public, max-age=60").json({
        ok: true, systems, count: result.rowCount ?? systems.length,
        operationalCount: systems.filter(item => item.maturity_status === "operational").length,
        liveDataCount: systems.filter(item => item.data_status === "live").length,
        note: "این فهرست نقشهٔ راه حوزه‌های شهری است؛ وضعیت برنامه‌ریزی به‌معنای اتصال یا بهره‌برداری واقعی نیست."
      });
    } catch (error) { return publicError(res, error, "دریافت فهرست سامانه‌های شهری ممکن نشد."); }
  });

  router.get("/systems/:slug", async (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!/^[a-z0-9-]{2,80}$/.test(slug)) return res.status(400).json({ ok: false, error: "شناسهٔ سامانه معتبر نیست." });
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT slug, display_name, domain, summary, maturity_status, data_status,
                permission_mode, metadata, updated_at
         FROM world_systems WHERE slug=$1 AND is_public=TRUE LIMIT 1`, [slug]
      );
      if (!result.rowCount) return res.status(404).json({ ok: false, error: "سامانهٔ شهری پیدا نشد." });
      return res.set("Cache-Control", "public, max-age=60").json({ ok: true, system: result.rows[0] });
    } catch (error) { return publicError(res, error, "دریافت جزئیات سامانه ممکن نشد."); }
  });

  router.get("/scenarios", async (_req, res) => {
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT slug, display_name, domain, scenario_type, description,
                simulation_status, data_requirement, requires_live_data,
                requires_human_approval, external_effects_enabled, model_profile,
                metadata, sort_order, updated_at
         FROM world_scenarios WHERE is_public=TRUE
         ORDER BY sort_order, display_name`
      );
      const scenarios = result.rows;
      return res.set("Cache-Control", "public, max-age=60").json({
        ok: true, scenarios, count: result.rowCount ?? scenarios.length,
        runnableCount: scenarios.filter(scenario => scenario.simulation_status === "ready").length,
        previewAvailableCount: listSimulationModels().length,
        externalEffectsEnabled: false,
        note: "پیش‌نمایش‌های قطعی و فرضی در دسترس‌اند؛ اجرای عملیاتی، اتصال دادهٔ زنده و اثرگذاری بر جهان واقعی فعال نیست."
      });
    } catch (error) { return publicError(res, error, "دریافت قالب‌های شبیه‌سازی ممکن نشد."); }
  });



  router.get("/simulation/models", (_req, res) => {
    return res.set("Cache-Control", "public, max-age=300").json({
      ok: true, model: "suraya-deterministic-preview-v1",
      models: listSimulationModels(), count: listSimulationModels().length,
      liveDataConnected: false, externalEffectsEnabled: false
    });
  });

  router.post("/scenarios/:slug/preview", identityRateLimit, async (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!/^[a-z0-9-]{2,100}$/.test(slug)) return res.status(400).json({ ok: false, error: "شناسهٔ سناریو معتبر نیست." });
    if (!ready()) return unavailable(res);
    try {
      const published = await pool.query(
        "SELECT slug FROM world_scenarios WHERE slug=$1 AND is_public=TRUE LIMIT 1", [slug]
      );
      if (!published.rowCount) return res.status(404).json({ ok: false, error: "قالب سناریو پیدا نشد." });
      const preview = previewScenario(slug, req.body?.inputs || {});
      return res.set("Cache-Control", "no-store").json({
        ok: true, preview,
        note: "این محاسبه فقط یک پیش‌نمایش فرضی با ورودی‌های کاربر است؛ دادهٔ زنده، کالیبراسیون محلی یا اثر عملیاتی ندارد."
      });
    } catch (error) {
      if (error.status === 400 || error.status === 404) return res.status(error.status).json({ ok: false, error: error.message });
      return publicError(res, error, "ساخت پیش‌نمایش سناریو ممکن نشد.");
    }
  });

  router.get("/scenarios/:slug", async (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!/^[a-z0-9-]{2,100}$/.test(slug)) return res.status(400).json({ ok: false, error: "شناسهٔ سناریو معتبر نیست." });
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT slug, display_name, domain, scenario_type, description,
                simulation_status, data_requirement, requires_live_data,
                requires_human_approval, external_effects_enabled, model_profile,
                metadata, updated_at
         FROM world_scenarios WHERE slug=$1 AND is_public=TRUE LIMIT 1`, [slug]
      );
      if (!result.rowCount) return res.status(404).json({ ok: false, error: "قالب سناریو پیدا نشد." });
      return res.set("Cache-Control", "public, max-age=60").json({ ok: true, scenario: result.rows[0] });
    } catch (error) { return publicError(res, error, "دریافت جزئیات سناریو ممکن نشد."); }
  });



  router.post("/identity/challenge", identityRateLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    const purpose = req.body?.purpose;
    const publicKey = parseEd25519PublicKey(req.body?.publicKey);
    if (!publicKey) return res.status(400).json({ ok: false, error: "کلید عمومی Ed25519 معتبر نیست." });
    if (!["register","contribution","profile","resolve","revoke","game-profile","game-activity","game-presence","game-session","contact-bind"].includes(purpose)) return res.status(400).json({ ok: false, error: "هدف درخواست هویت معتبر نیست." });
    try {
      await pool.query("DELETE FROM world_identity_challenges WHERE expires_at < NOW() - INTERVAL '1 day' OR consumed_at < NOW() - INTERVAL '1 day'");
      if (purpose === "register") {
        const exists = await pool.query("SELECT 1 FROM world_citizens WHERE key_fingerprint=$1 LIMIT 1", [publicKey.fingerprint]);
        if (exists.rowCount) return res.status(409).json({ ok: false, error: "این کلید قبلاً ثبت شده است." });
      } else {
        const citizen = await pool.query("SELECT 1 FROM world_citizens WHERE key_fingerprint=$1 AND identity_model='self-controlled-key' AND account_status='active' LIMIT 1", [publicKey.fingerprint]);
        if (!citizen.rowCount) return res.status(404).json({ ok: false, error: "هویت فعال متصل به این کلید پیدا نشد." });
      }
      const challengeId = randomUUID();
      const challenge = randomBytes(32);
      const inserted = await pool.query(
        `INSERT INTO world_identity_challenges(challenge_id,key_fingerprint,challenge_hash,purpose,expires_at)
         VALUES ($1,$2,$3,$4,NOW()+INTERVAL '5 minutes')
         RETURNING expires_at`,
        [challengeId, publicKey.fingerprint, createHash("sha256").update(challenge).digest("hex"), purpose]
      );
      return res.set("Cache-Control", "no-store").json({
        ok: true, challengeId, challenge: challenge.toString("base64url"),
        expiresAt: inserted.rows[0].expires_at, algorithm: "Ed25519",
        note: "این چالش یک‌بارمصرف و پنج‌دقیقه‌ای است؛ کلید خصوصی نباید به سرور ارسال شود."
      });
    } catch (error) { return publicError(res, error, "ساخت چالش هویت ممکن نشد."); }
  });


  // Verified contact channels are recovery/notification factors; the self-controlled key remains the citizen identity.
  function normalizeContact(type, raw) {
    const value = typeof raw === "string" ? raw.trim() : "";
    if (type === "email") {
      const normalized = value.toLowerCase();
      if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return null;
      return { value: normalized, normalized };
    }
    if (type === "phone") {
      const digits = value.replace(/[\s()-]/g, "");
      const normalized = digits.startsWith("0098") ? "+" + digits.slice(2)
        : digits.startsWith("09") && digits.length === 11 ? "+98" + digits.slice(1)
        : digits.startsWith("989") && digits.length === 12 ? "+" + digits
        : digits;
      if (!/^\+989[0-9]{9}$/.test(normalized)) return null;
      return { value: normalized, normalized };
    }
    return null;
  }

  function contactCodeHash(challengeId, code, pepper) {
    return createHmac("sha256", pepper).update(challengeId + ":" + code).digest("hex");
  }

  async function deliverContactCode(type, value, code) {
    if (type === "email") {
      const subject = "کد تأیید حساب ثریا";
      const text = "کد تأیید حساب ثریا: " + code + "\nاین کد ۱۰ دقیقه اعتبار دارد و آن را در اختیار هیچ‌کس قرار ندهید.";
      const html = "<div dir=\"rtl\"><h2>تأیید حساب ثریا</h2><p>کد یک‌بارمصرف شما:</p><strong style=\"font-size:28px;letter-spacing:6px\">" + code + "</strong><p>اعتبار: ۱۰ دقیقه</p></div>";
      if (env.RESEND_API_KEY && env.SURAYA_EMAIL_FROM) {
        const response = await fetchImpl("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ from: env.SURAYA_EMAIL_FROM, to: [value], subject, text, html })
        });
        if (!response.ok) throw new Error("EMAIL_DELIVERY_FAILED");
        return;
      }
      if (env.SURAYA_SMTP_HOST && env.SURAYA_SMTP_USER && env.SURAYA_SMTP_PASS) {
        const transporter = nodemailer.createTransport({
          host: env.SURAYA_SMTP_HOST, port: Number(env.SURAYA_SMTP_PORT || 465),
          secure: env.SURAYA_SMTP_SECURE !== "false",
          auth: { user: env.SURAYA_SMTP_USER, pass: env.SURAYA_SMTP_PASS }
        });
        await transporter.sendMail({ from: env.SURAYA_EMAIL_FROM || env.SURAYA_SMTP_USER, to: value, subject, text, html });
        return;
      }
      throw new Error("EMAIL_DELIVERY_NOT_CONFIGURED");
    }
    if (env.KAVENEGAR_API_KEY && env.SURAYA_KAVENEGAR_TEMPLATE) {
      const url = new URL("https://api.kavenegar.com/v1/" + encodeURIComponent(env.KAVENEGAR_API_KEY) + "/verify/lookup.json");
      url.searchParams.set("receptor", value);
      url.searchParams.set("token", code);
      url.searchParams.set("template", env.SURAYA_KAVENEGAR_TEMPLATE);
      const response = await fetchImpl(url, { method: "GET" });
      const result = await response.json().catch(() => null);
      if (!response.ok || Number(result?.return?.status) !== 200) throw new Error("SMS_DELIVERY_FAILED");
      return;
    }
    if (!env.SURAYA_SMS_API_URL || !env.SURAYA_SMS_API_TOKEN) throw new Error("SMS_DELIVERY_NOT_CONFIGURED");
    const response = await fetchImpl(env.SURAYA_SMS_API_URL, {
      method: "POST",
      headers: { Authorization: "Bearer " + env.SURAYA_SMS_API_TOKEN, "Content-Type": "application/json" },
      body: JSON.stringify({ to: value, message: "کد تأیید ثریا: " + code + " (اعتبار ۱۰ دقیقه)", template: "suraya-verification" })
    });
    if (!response.ok) throw new Error("SMS_DELIVERY_FAILED");
  }

  router.get("/account/contact/methods", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const emailAvailable = Boolean(
      (env.RESEND_API_KEY && env.SURAYA_EMAIL_FROM) ||
      (env.SURAYA_SMTP_HOST && env.SURAYA_SMTP_USER && env.SURAYA_SMTP_PASS)
    );
    const phoneAvailable = Boolean(
      (env.KAVENEGAR_API_KEY && env.SURAYA_KAVENEGAR_TEMPLATE) ||
      (env.SURAYA_SMS_API_URL && env.SURAYA_SMS_API_TOKEN)
    );
    return res.json({
      ok: true,
      channels: {
        email: { available: emailAvailable },
        phone: { available: phoneAvailable }
      }
    });
  });

  router.post("/account/contact/request", identityRateLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    const contactType = req.body?.contactType;
    const contact = normalizeContact(contactType, req.body?.contactValue);
    const publicKey = parseEd25519PublicKey(req.body?.publicKey);
    const challengeId = String(req.body?.challengeId || "").toLowerCase();
    const proof = validChallengeInput(req.body?.challenge, req.body?.signature);
    if (!contact || !publicKey || !proof || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(challengeId))
      return res.status(400).json({ ok: false, error: "نوع راه ارتباطی، مقدار یا اثبات مالکیت هویت معتبر نیست." });
    if (!env.SURAYA_OTP_PEPPER) return res.status(503).json({ ok: false, error: "زیرساخت امن کد تأیید هنوز پیکربندی نشده است." });
    try {
      const challenge = await pool.query(
        `SELECT challenge.challenge_hash,citizen.citizen_id,citizen.key_fingerprint
         FROM world_identity_challenges challenge
         JOIN world_citizens citizen ON citizen.key_fingerprint=challenge.key_fingerprint
         WHERE challenge.challenge_id=$1 AND challenge.purpose='contact-bind'
           AND challenge.consumed_at IS NULL AND challenge.expires_at>NOW()
           AND citizen.identity_model='self-controlled-key' AND citizen.account_status='active'
         LIMIT 1`, [challengeId]);
      if (!challenge.rowCount || challenge.rows[0].key_fingerprint.trim() !== publicKey.fingerprint ||
          challenge.rows[0].challenge_hash.trim() !== proof.challengeHash ||
          !verifySignature(null, identityProofMessage(proof.challengeBytes, "contact-bind",
            { contactType, contactValue: contact.normalized }), publicKey.key, proof.signatureBytes))
        return res.status(401).json({ ok: false, error: "اثبات مالکیت هویت معتبر یا منقضی است." });
      const duplicate = await pool.query(
        "SELECT 1 FROM world_citizen_contacts WHERE contact_type=$1 AND normalized_value=$2 AND citizen_id<>$3 LIMIT 1",
        [contactType, contact.normalized, challenge.rows[0].citizen_id]);
      if (duplicate.rowCount) return res.status(409).json({ ok: false, error: "این راه ارتباطی قبلاً به حساب دیگری متصل شده است." });
      const recent = await pool.query(
        "SELECT COUNT(*)::int AS count FROM world_contact_verification_challenges WHERE citizen_id=$1 AND created_at>NOW()-INTERVAL '15 minutes'",
        [challenge.rows[0].citizen_id]);
      if (Number(recent.rows[0]?.count || 0) >= 3) return res.status(429).json({ ok: false, error: "برای دریافت کدهای بیشتر ۱۵ دقیقه صبر کنید." });
      const code = String(randomInt(0, 1000000)).padStart(6, "0");
      const verificationId = randomUUID();
      await deliverContactCode(contactType, contact.value, code);
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const consumed = await client.query(
          "UPDATE world_identity_challenges SET consumed_at=NOW() WHERE challenge_id=$1 AND consumed_at IS NULL AND expires_at>NOW() RETURNING challenge_id",
          [challengeId]);
        if (!consumed.rowCount) { await client.query("ROLLBACK"); return res.status(409).json({ ok: false, error: "چالش قبلاً استفاده شده است؛ دوباره تلاش کنید." }); }
        await client.query(
          `INSERT INTO world_contact_verification_challenges
           (challenge_id,citizen_id,contact_type,contact_value,normalized_value,code_hash,expires_at)
           VALUES($1,$2,$3,$4,$5,$6,NOW()+INTERVAL '10 minutes')`,
          [verificationId, challenge.rows[0].citizen_id, contactType, contact.value, contact.normalized,
            contactCodeHash(verificationId, code, env.SURAYA_OTP_PEPPER)]);
        await client.query("COMMIT");
      } catch (error) { await client.query("ROLLBACK").catch(() => {}); throw error; }
      finally { client.release(); }
      return res.set("Cache-Control", "no-store").status(202).json({
        ok: true, verificationId, contactType, expiresInSeconds: 600,
        maskedContact: contactType === "email" ? contact.value.replace(/^(.).+(@.*)$/, "$1•••$2") : contact.value.slice(0, 5) + "••••" + contact.value.slice(-2),
        note: "کد تأیید ارسال شد؛ کلید خصوصی هویت به سرور ارسال نشده است."
      });
    } catch (error) {
      if (error.message === "EMAIL_DELIVERY_NOT_CONFIGURED" || error.message === "SMS_DELIVERY_NOT_CONFIGURED")
        return res.status(503).json({ ok: false, error: "ارسال این نوع کد هنوز در تنظیمات سرویس فعال نشده است." });
      if (error.message === "EMAIL_DELIVERY_FAILED" || error.message === "SMS_DELIVERY_FAILED")
        return res.status(502).json({ ok: false, error: "سرویس ارسال کد پاسخ موفق نداد؛ بعداً دوباره تلاش کنید." });
      return publicError(res, error, "درخواست کد تأیید ناموفق بود.");
    }
  });

  router.post("/account/contact/verify", identityRateLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    const verificationId = String(req.body?.verificationId || "").toLowerCase();
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(verificationId) || !/^\d{6}$/.test(code))
      return res.status(400).json({ ok: false, error: "شناسه یا کد تأیید معتبر نیست." });
    if (!env.SURAYA_OTP_PEPPER) return res.status(503).json({ ok: false, error: "زیرساخت امن کد تأیید هنوز پیکربندی نشده است." });
    let client;
    try {
      client = await pool.connect(); await client.query("BEGIN");
      const result = await client.query(
        "SELECT * FROM world_contact_verification_challenges WHERE challenge_id=$1 AND consumed_at IS NULL AND expires_at>NOW() FOR UPDATE",
        [verificationId]);
      if (!result.rowCount) { await client.query("ROLLBACK"); return res.status(410).json({ ok: false, error: "کد تأیید منقضی یا قبلاً مصرف شده است." }); }
      const row = result.rows[0];
      if (row.attempts >= 5) { await client.query("ROLLBACK"); return res.status(429).json({ ok: false, error: "تعداد تلاش‌های مجاز تمام شده است." }); }
      const expected = Buffer.from(row.code_hash.trim(), "hex");
      const actual = Buffer.from(contactCodeHash(verificationId, code, env.SURAYA_OTP_PEPPER), "hex");
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        await client.query("UPDATE world_contact_verification_challenges SET attempts=attempts+1 WHERE challenge_id=$1", [verificationId]);
        await client.query("COMMIT");
        return res.status(401).json({ ok: false, error: "کد تأیید اشتباه است." });
      }
      const existing = await client.query(
        "SELECT citizen_id FROM world_citizen_contacts WHERE contact_type=$1 AND normalized_value=$2 FOR UPDATE",
        [row.contact_type, row.normalized_value]);
      if (existing.rowCount && Number(existing.rows[0].citizen_id) !== Number(row.citizen_id)) {
        await client.query("ROLLBACK"); return res.status(409).json({ ok: false, error: "این راه ارتباطی به حساب دیگری متصل است." });
      }
      const saved = await client.query(
        `INSERT INTO world_citizen_contacts(citizen_id,contact_type,contact_value,normalized_value,is_primary)
         VALUES($1,$2,$3,$4,NOT EXISTS(SELECT 1 FROM world_citizen_contacts WHERE citizen_id=$1 AND contact_type=$2))
         ON CONFLICT(contact_type,normalized_value) DO UPDATE SET verified_at=NOW(),updated_at=NOW()
         WHERE world_citizen_contacts.citizen_id=EXCLUDED.citizen_id
         RETURNING contact_type,normalized_value,verified_at,is_primary`,
        [row.citizen_id,row.contact_type,row.contact_value,row.normalized_value]);
      if (!saved.rowCount) { await client.query("ROLLBACK"); return res.status(409).json({ ok:false,error:"این راه ارتباطی هم‌زمان به حساب دیگری متصل شده است." }); }
      await client.query("UPDATE world_contact_verification_challenges SET consumed_at=NOW() WHERE challenge_id=$1", [verificationId]);
      await appendIdentityAudit(client, "citizen.contact_verified", row.citizen_id,
        { contactType: row.contact_type, contactFingerprint: createHash("sha256").update(row.normalized_value).digest("hex") });
      await client.query("COMMIT");
      const masked = row.contact_type === "email" ? row.contact_value.replace(/^(.).+(@.*)$/, "$1•••$2")
        : row.contact_value.slice(0,5) + "••••" + row.contact_value.slice(-2);
      return res.set("Cache-Control","no-store").json({ ok:true,verified:true,contact:{type:saved.rows[0].contact_type,masked,verifiedAt:saved.rows[0].verified_at,isPrimary:saved.rows[0].is_primary},
        note:"راه ارتباطی تأیید شد؛ این تأیید به‌تنهایی احراز هویت حقوقی یا مالی نیست." });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return publicError(res,error,"ثبت تأیید راه ارتباطی ناموفق بود.");
    } finally { client?.release(); }
  });

  router.post("/identity/register", identityRateLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    const challengeId = String(req.body?.challengeId || "").toLowerCase();
    const publicAlias = typeof req.body?.publicAlias === "string" ? req.body.publicAlias.trim() : "";
    const publicKey = parseEd25519PublicKey(req.body?.publicKey);
    const proof = validChallengeInput(req.body?.challenge, req.body?.signature);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(challengeId)) return res.status(400).json({ ok: false, error: "شناسه چالش معتبر نیست." });
    if (!/^[\p{L}\p{M}\p{N}_ \u200c\u200d-]{2,40}$/u.test(publicAlias)) return res.status(400).json({ ok: false, error: "نام مستعار عمومی معتبر نیست." });
    if (!publicKey || !proof) return res.status(400).json({ ok: false, error: "کلید عمومی یا امضای رمزنگاری‌شده معتبر نیست." });
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const challengeRow = await client.query(
        `SELECT challenge_id,key_fingerprint,challenge_hash
         FROM world_identity_challenges
         WHERE challenge_id=$1 AND purpose='register' AND consumed_at IS NULL AND expires_at>NOW()
         FOR UPDATE`, [challengeId]
      );
      if (!challengeRow.rowCount || challengeRow.rows[0].key_fingerprint.trim() !== publicKey.fingerprint ||
          challengeRow.rows[0].challenge_hash.trim() !== proof.challengeHash ||
          !verifySignature(null, identityProofMessage(proof.challengeBytes, "register", { publicAlias }), publicKey.key, proof.signatureBytes)) {
        await client.query("ROLLBACK");
        return res.status(401).json({ ok: false, error: "اثبات مالکیت کلید نامعتبر، منقضی یا مصرف‌شده است." });
      }
      const created = await client.query(
        `INSERT INTO world_citizens
          (public_id,public_alias,display_name,identity_model,public_key,key_fingerprint,public_profile)
         VALUES ($1,$2,$2,'self-controlled-key',$3,$4,FALSE)
         RETURNING citizen_id,public_id,public_alias,identity_model,public_profile,account_status,created_at`,
        [randomUUID(), publicAlias, publicKey.encoded, publicKey.fingerprint]
      );
      const citizen = created.rows[0];
      await client.query("UPDATE world_identity_challenges SET consumed_at=NOW() WHERE challenge_id=$1", [challengeId]);
      const audit = await appendIdentityAudit(client, "citizen.key_identity_registered", citizen.citizen_id,
        { publicId: citizen.public_id, publicAlias: citizen.public_alias, keyFingerprint: publicKey.fingerprint });
      await client.query("COMMIT");
      return res.status(201).json({ ok: true, citizen, audit,
        note: "این هویت با کلید تحت کنترل کاربر ثبت شده است؛ هویت حقوقی یا دولتی را تأیید نمی‌کند." });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      if (error.code === "23505") return res.status(409).json({ ok: false, error: "نام مستعار یا کلید قبلاً ثبت شده است." });
      return publicError(res, error, "ثبت هویت خودکنترل‌شده ناموفق بود.");
    } finally { client?.release(); }
  });



  router.post("/identity/revoke", identityRateLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    const challengeId = String(req.body?.challengeId || "").toLowerCase();
    const proof = validChallengeInput(req.body?.challenge, req.body?.signature);
    const confirmRevocation = req.body?.confirm === true;
    if (!confirmRevocation) return res.status(400).json({ ok: false, error: "برای ابطال هویت باید صریحاً تأیید کنید." });
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(challengeId) || !proof) return res.status(400).json({ ok: false, error: "چالش یا امضای هویت معتبر نیست." });
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const match = await client.query(
        `SELECT challenge.key_fingerprint,challenge.challenge_hash,
                citizen.citizen_id,citizen.public_id,citizen.public_alias,citizen.public_key
         FROM world_identity_challenges challenge
         JOIN world_citizens citizen ON citizen.key_fingerprint=challenge.key_fingerprint
         WHERE challenge.challenge_id=$1 AND challenge.purpose='revoke'
           AND challenge.consumed_at IS NULL AND challenge.expires_at>NOW()
           AND citizen.identity_model='self-controlled-key' AND citizen.account_status='active'
         FOR UPDATE OF challenge,citizen`, [challengeId]
      );
      if (!match.rowCount || match.rows[0].challenge_hash.trim() !== proof.challengeHash) {
        await client.query("ROLLBACK"); return res.status(401).json({ ok: false, error: "چالش ابطال هویت نامعتبر یا منقضی است." });
      }
      const citizen = match.rows[0];
      const key = parseEd25519PublicKey(citizen.public_key);
      if (!key || key.fingerprint !== citizen.key_fingerprint.trim() ||
          !verifySignature(null, identityProofMessage(proof.challengeBytes, "revoke", { confirm: true }), key.key, proof.signatureBytes)) {
        await client.query("ROLLBACK"); return res.status(401).json({ ok: false, error: "امضای ابطال هویت معتبر نیست." });
      }
      await client.query(
        "UPDATE world_citizens SET account_status='suspended',public_profile=FALSE,identity_revoked_at=NOW(),updated_at=NOW() WHERE citizen_id=$1",
        [citizen.citizen_id]
      );
      await client.query("UPDATE world_contributions SET public_visibility=FALSE,updated_at=NOW() WHERE citizen_id=$1", [citizen.citizen_id]);
      await client.query("UPDATE world_identity_challenges SET consumed_at=NOW() WHERE challenge_id=$1", [challengeId]);
      const audit = await appendIdentityAudit(client, "citizen.identity_revoked_by_owner", citizen.citizen_id,
        { publicId: citizen.public_id, revocation: "owner-signed", publicVisibilityRemoved: true });
      await client.query("COMMIT");
      return res.set("Cache-Control", "no-store").json({
        ok: true, revoked: true, publicProfile: false,
        note: "هویت تعلیق شد؛ پروفایل و مشارکت‌های عمومی پنهان شدند. این اقدام از طریق پنل عمومی قابل بازگشت نیست.",
        audit
      });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return publicError(res, error, "ابطال هویت ناموفق بود.");
    } finally { client?.release(); }
  });

  router.post("/identity/resolve", identityRateLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    const challengeId = String(req.body?.challengeId || "").toLowerCase();
    const proof = validChallengeInput(req.body?.challenge, req.body?.signature);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(challengeId) || !proof) return res.status(400).json({ ok: false, error: "چالش یا امضای هویت معتبر نیست." });
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const match = await client.query(
        `SELECT challenge.key_fingerprint,challenge.challenge_hash,
                citizen.citizen_id,citizen.public_id,citizen.public_alias,citizen.identity_model,citizen.public_profile,citizen.account_status
         FROM world_identity_challenges challenge
         JOIN world_citizens citizen ON citizen.key_fingerprint=challenge.key_fingerprint
         WHERE challenge.challenge_id=$1 AND challenge.purpose='resolve'
           AND challenge.consumed_at IS NULL AND challenge.expires_at>NOW()
           AND citizen.identity_model='self-controlled-key' AND citizen.account_status='active'
         FOR UPDATE OF challenge,citizen`, [challengeId]
      );
      if (!match.rowCount || match.rows[0].challenge_hash.trim() !== proof.challengeHash) {
        await client.query("ROLLBACK"); return res.status(401).json({ ok: false, error: "چالش بازیابی هویت نامعتبر یا منقضی است." });
      }
      const citizen = match.rows[0];
      const keyRow = await client.query("SELECT public_key FROM world_citizens WHERE citizen_id=$1", [citizen.citizen_id]);
      const key = parseEd25519PublicKey(keyRow.rows[0]?.public_key);
      if (!key || key.fingerprint !== citizen.key_fingerprint.trim() ||
          !verifySignature(null, identityProofMessage(proof.challengeBytes, "resolve", {}), key.key, proof.signatureBytes)) {
        await client.query("ROLLBACK"); return res.status(401).json({ ok: false, error: "اثبات مالکیت کلید نامعتبر است." });
      }
      await client.query("UPDATE world_identity_challenges SET consumed_at=NOW() WHERE challenge_id=$1", [challengeId]);
      await client.query("COMMIT");
      return res.set("Cache-Control", "no-store").json({
        ok: true,
        citizen: { public_id: citizen.public_id, public_alias: citizen.public_alias,
          identity_model: citizen.identity_model, public_profile: citizen.public_profile, account_status: citizen.account_status },
        note: "پیوند هویت با امضای کلید خصوصی بازیابی شد؛ هیچ کلید خصوصی از سرور دریافت نمی‌شود."
      });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return publicError(res, error, "بازیابی پیوند هویت ناموفق بود.");
    } finally { client?.release(); }
  });

  router.patch("/identity/profile", identityRateLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    const challengeId = String(req.body?.challengeId || "").toLowerCase();
    const proof = validChallengeInput(req.body?.challenge, req.body?.signature);
    const publicProfile = req.body?.publicProfile === true;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(challengeId) || !proof) return res.status(400).json({ ok: false, error: "چالش یا امضای هویت معتبر نیست." });
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const match = await client.query(
        `SELECT challenge.key_fingerprint,citizen.citizen_id,citizen.public_id
         FROM world_identity_challenges challenge
         JOIN world_citizens citizen ON citizen.key_fingerprint=challenge.key_fingerprint
         WHERE challenge.challenge_id=$1 AND challenge.purpose='profile'
           AND challenge.consumed_at IS NULL AND challenge.expires_at>NOW()
           AND citizen.identity_model='self-controlled-key' AND citizen.account_status='active'
         FOR UPDATE OF challenge,citizen`, [challengeId]
      );
      if (!match.rowCount || createHash("sha256").update(proof.challengeBytes).digest("hex") !== (await client.query("SELECT challenge_hash FROM world_identity_challenges WHERE challenge_id=$1", [challengeId])).rows[0]?.challenge_hash?.trim()) {
        await client.query("ROLLBACK"); return res.status(401).json({ ok: false, error: "چالش هویت نامعتبر یا منقضی است." });
      }
      const citizen = match.rows[0];
      const key = parseEd25519PublicKey((await client.query("SELECT public_key FROM world_citizens WHERE citizen_id=$1", [citizen.citizen_id])).rows[0].public_key);
      if (!key || key.fingerprint !== match.rows[0].key_fingerprint.trim() ||
          !verifySignature(null, identityProofMessage(proof.challengeBytes, "profile", { publicProfile }), key.key, proof.signatureBytes)) {
        await client.query("ROLLBACK"); return res.status(401).json({ ok: false, error: "امضای کلید معتبر نیست." });
      }
      await client.query("UPDATE world_citizens SET public_profile=$2,updated_at=NOW() WHERE citizen_id=$1", [citizen.citizen_id, publicProfile]);
      await client.query("UPDATE world_identity_challenges SET consumed_at=NOW() WHERE challenge_id=$1", [challengeId]);
      const audit = await appendIdentityAudit(client, "citizen.public_profile_consent_changed", citizen.citizen_id,
        { publicId: citizen.public_id, publicProfile });
      await client.query("COMMIT");
      return res.json({ ok: true, publicProfile, audit });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return publicError(res, error, "به‌روزرسانی رضایت پروفایل ناموفق بود.");
    } finally { client?.release(); }
  });

  router.post("/participation/contributions", identityRateLimit, async (req, res) => {
    if (!ready()) return unavailable(res);
    const challengeId = String(req.body?.challengeId || "").toLowerCase();
    const proof = validChallengeInput(req.body?.challenge, req.body?.signature);
    const type = req.body?.type;
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const summary = typeof req.body?.summary === "string" ? req.body.summary.trim() : "";
    const evidenceUrl = typeof req.body?.evidenceUrl === "string" && req.body.evidenceUrl.trim() ? req.body.evidenceUrl.trim() : null;
    const sourceSlug = typeof req.body?.sourceSlug === "string" && req.body.sourceSlug.trim() ? req.body.sourceSlug.trim().toLowerCase() : null;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(challengeId) || !proof) return res.status(400).json({ ok: false, error: "چالش یا امضای هویت معتبر نیست." });
    const allowedTypes = new Set(["mapping","heritage","environment","accessibility","translation","research","community-care","software","education","other"]);
    if (!allowedTypes.has(type)) return res.status(400).json({ ok: false, error: "نوع مشارکت پشتیبانی نمی‌شود." });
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
      const match = await client.query(
        `SELECT challenge.key_fingerprint,citizen.citizen_id,citizen.public_id,citizen.public_key
         FROM world_identity_challenges challenge
         JOIN world_citizens citizen ON citizen.key_fingerprint=challenge.key_fingerprint
         WHERE challenge.challenge_id=$1 AND challenge.purpose='contribution'
           AND challenge.consumed_at IS NULL AND challenge.expires_at>NOW()
           AND citizen.identity_model='self-controlled-key' AND citizen.account_status='active'
         FOR UPDATE OF challenge,citizen`, [challengeId]
      );
      if (!match.rowCount || createHash("sha256").update(proof.challengeBytes).digest("hex") !== (await client.query("SELECT challenge_hash FROM world_identity_challenges WHERE challenge_id=$1", [challengeId])).rows[0]?.challenge_hash?.trim()) {
        await client.query("ROLLBACK"); return res.status(401).json({ ok: false, error: "چالش هویت نامعتبر یا منقضی است." });
      }
      const citizen = match.rows[0];
      const key = parseEd25519PublicKey(citizen.public_key);
      if (!key || key.fingerprint !== citizen.key_fingerprint.trim() ||
          !verifySignature(null, identityProofMessage(proof.challengeBytes, "contribution", { type, title, summary, evidenceUrl, sourceSlug }), key.key, proof.signatureBytes)) {
        await client.query("ROLLBACK"); return res.status(401).json({ ok: false, error: "امضای کلید معتبر نیست." });
      }
      if (sourceSlug) {
        const source = await client.query("SELECT source_id FROM world_data_sources WHERE slug=$1 AND is_public=TRUE LIMIT 1", [sourceSlug]);
        if (!source.rowCount) { await client.query("ROLLBACK"); return res.status(400).json({ ok: false, error: "منبع ثبت‌شده و عمومی پیدا نشد." }); }
      }
      const created = await client.query(
        `INSERT INTO world_contributions(public_id,citizen_id,contribution_type,title,summary,evidence_url,source_slug)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING public_id,contribution_type,title,summary,review_status,reputation_points,created_at`,
        [randomUUID(), citizen.citizen_id, type, title, summary, evidenceUrl, sourceSlug]
      );
      await client.query("UPDATE world_identity_challenges SET consumed_at=NOW() WHERE challenge_id=$1", [challengeId]);
      const audit = await appendIdentityAudit(client, "contribution.submitted_by_citizen_key", citizen.citizen_id,
        { publicId: created.rows[0].public_id, contributionType: type, title });
      await client.query("COMMIT");
      return res.status(201).json({ ok: true, contribution: created.rows[0], audit,
        note: "مشارکت برای بازبینی انسانی ثبت شد؛ امتیاز تا زمان تأیید مدرک صفر می‌ماند." });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return publicError(res, error, "ثبت مشارکت امضاشده ناموفق بود.");
    } finally { client?.release(); }
  });


  router.get("/participation/reputation-policy", (_req, res) => {
    return res.set("Cache-Control", "public, max-age=300").json({
      ok: true, policy: reputationPolicySummary(),
      note: "امتیازها غیرمالی و غیرقابل‌انتقال‌اند؛ پیشنهاد الگوریتمی جایگزین بازبینی انسانی نمی‌شود."
    });
  });

  router.get("/participation", async (_req, res) => {
    if (!ready()) return unavailable(res);
    try {
      const [citizens, contributions, points, categories] = await Promise.all([
        pool.query("SELECT COUNT(*)::int AS count FROM world_citizens WHERE account_status='active' AND public_profile=TRUE"),
        pool.query("SELECT COUNT(*)::int AS count FROM world_contributions contribution JOIN world_citizens citizen ON citizen.citizen_id=contribution.citizen_id WHERE contribution.review_status='verified' AND contribution.public_visibility=TRUE AND citizen.account_status='active' AND citizen.public_profile=TRUE"),
        pool.query("SELECT COALESCE(SUM(contribution.reputation_points),0)::int AS total FROM world_contributions contribution JOIN world_citizens citizen ON citizen.citizen_id=contribution.citizen_id WHERE contribution.review_status='verified' AND contribution.public_visibility=TRUE AND citizen.account_status='active' AND citizen.public_profile=TRUE"),
        pool.query("SELECT contribution.contribution_type, COUNT(*)::int AS verified_count, COALESCE(SUM(contribution.reputation_points),0)::int AS reputation_points FROM world_contributions contribution JOIN world_citizens citizen ON citizen.citizen_id=contribution.citizen_id WHERE contribution.review_status='verified' AND contribution.public_visibility=TRUE AND citizen.account_status='active' AND citizen.public_profile=TRUE GROUP BY contribution.contribution_type ORDER BY verified_count DESC, contribution.contribution_type")
      ]);
      return res.set("Cache-Control", "public, max-age=30").json({
        ok: true, identityModel: "operator-created-pseudonym",
        counts: {
          activePublicCitizens: citizens.rows[0]?.count || 0,
          verifiedPublicContributions: contributions.rows[0]?.count || 0,
          nonFinancialReputationPoints: points.rows[0]?.total || 0
        },
        categories: categories.rows,
        publicSelfRegistration: false,
        financialValue: false,
        note: "امتیازها فقط شاخص مشارکت تأییدشده‌اند؛ پول، توکن، دارایی قابل انتقال یا تعهد مالی نیستند. ثبت‌نام عمومی هنوز فعال نشده است."
      });
    } catch (error) { return publicError(res, error, "دریافت شاخص‌های مشارکت ممکن نشد."); }
  });

  router.get("/participation/contributions", async (req, res) => {
    if (!ready()) return unavailable(res);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const type = typeof req.query.type === "string" ? req.query.type.trim() : "";
    const allowed = new Set(["mapping","heritage","environment","accessibility","translation","research","community-care","software","education","other"]);
    if (type && !allowed.has(type)) return res.status(400).json({ ok: false, error: "دستهٔ مشارکت معتبر نیست." });
    try {
      const result = await pool.query(
        `SELECT contribution.public_id, contribution.contribution_type, contribution.title,
                contribution.summary, contribution.reputation_points, contribution.created_at,
                citizen.public_alias
         FROM world_contributions contribution
         JOIN world_citizens citizen ON citizen.citizen_id=contribution.citizen_id
         WHERE contribution.review_status='verified' AND contribution.public_visibility=TRUE
           AND citizen.account_status='active' AND citizen.public_profile=TRUE
           AND ($1::text='' OR contribution.contribution_type=$1)
         ORDER BY contribution.created_at DESC LIMIT $2`, [type, limit]
      );
      return res.set("Cache-Control", "public, max-age=30").json({
        ok: true, contributions: result.rows, count: result.rowCount,
        note: "فقط مشارکت‌های تأییدشده و عمومی نمایش داده می‌شوند؛ مدارک خصوصی و یادداشت بازبین منتشر نمی‌شوند."
      });
    } catch (error) { return publicError(res, error, "دریافت مشارکت‌های عمومی ممکن نشد."); }
  });

  router.get("/participation/leaderboard", async (req, res) => {
    if (!ready()) return unavailable(res);
    const limit = Math.min(25, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
    try {
      const result = await pool.query(
        `SELECT citizen.public_id, citizen.public_alias,
                COUNT(contribution.contribution_id)::int AS verified_contributions,
                COALESCE(SUM(contribution.reputation_points),0)::int AS reputation_points
         FROM world_citizens citizen
         JOIN world_contributions contribution ON contribution.citizen_id=citizen.citizen_id
         WHERE citizen.account_status='active' AND citizen.public_profile=TRUE
           AND contribution.review_status='verified' AND contribution.public_visibility=TRUE
         GROUP BY citizen.citizen_id
         ORDER BY reputation_points DESC, verified_contributions DESC, citizen.public_alias
         LIMIT $1`, [limit]
      );
      return res.set("Cache-Control", "public, max-age=30").json({
        ok: true, leaderboard: result.rows, count: result.rowCount,
        rankingBasis: "verified-non-financial-contributions",
        note: "رتبه‌بندی صرفاً بر اساس امتیاز غیرمالی مشارکت تأییدشده است و ارزش اقتصادی یا هویت حقوقی را نشان نمی‌دهد."
      });
    } catch (error) { return publicError(res, error, "دریافت رتبه‌بندی مشارکت ممکن نشد."); }
  });

  router.get("/participation/citizens/:publicId", async (req, res) => {
    const publicId = String(req.params.publicId || "").toLowerCase();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(publicId)) return res.status(400).json({ ok: false, error: "شناسه شهروند معتبر نیست." });
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT citizen.public_id, citizen.public_alias, citizen.created_at,
                COUNT(contribution.contribution_id)::int AS verified_contributions,
                COALESCE(SUM(contribution.reputation_points),0)::int AS reputation_points
         FROM world_citizens citizen
         LEFT JOIN world_contributions contribution ON contribution.citizen_id=citizen.citizen_id
           AND contribution.review_status='verified' AND contribution.public_visibility=TRUE
         WHERE citizen.public_id=$1 AND citizen.account_status='active' AND citizen.public_profile=TRUE
         GROUP BY citizen.citizen_id LIMIT 1`, [publicId]
      );
      if (!result.rowCount) return res.status(404).json({ ok: false, error: "پروفایل عمومی پیدا نشد." });
      return res.set("Cache-Control", "public, max-age=30").json({ ok: true, citizen: result.rows[0] });
    } catch (error) { return publicError(res, error, "دریافت پروفایل عمومی ممکن نشد."); }
  });

  router.get("/agents", async (_req, res) => {
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT agent.slug, agent.display_name, agent.agent_type, agent.description,
                agent.runtime_status, agent.autonomy_level, agent.data_scope, agent.enabled,
                agent.approval_required, agent.max_actions_per_hour, agent.daily_budget_usd,
                agent.model_profile, agent.metadata, agent.sort_order,
                COALESCE((
                  SELECT jsonb_agg(jsonb_build_object(
                    'permission_key', permission.permission_key,
                    'decision', permission.decision,
                    'scope', permission.scope,
                    'reason', permission.reason
                  ) ORDER BY permission.decision DESC, permission.permission_key)
                  FROM world_agent_permissions permission
                  WHERE permission.agent_id=agent.agent_id
                ), '[]'::jsonb) AS permissions
         FROM world_agent_profiles agent
         WHERE agent.is_public=TRUE
         ORDER BY agent.sort_order, agent.display_name`
      );
      const agents = result.rows;
      return res.set("Cache-Control", "public, max-age=60").json({
        ok: true, agents, count: result.rowCount ?? agents.length,
        enabledCount: agents.filter(agent => agent.enabled === true && agent.runtime_status === "active").length,
        executionEnabled: false,
        note: "این‌ها الگوهای طراحی عامل هستند؛ همه غیرفعال‌اند، مدل متصل نیست و هیچ اجرای خودکاری انجام نمی‌شود."
      });
    } catch (error) { return publicError(res, error, "دریافت فهرست موجودیت‌های هوشمند ممکن نشد."); }
  });

  router.get("/agents/:slug", async (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!/^[a-z0-9-]{2,100}$/.test(slug)) return res.status(400).json({ ok: false, error: "شناسهٔ عامل معتبر نیست." });
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT agent.slug, agent.display_name, agent.agent_type, agent.description,
                agent.runtime_status, agent.autonomy_level, agent.data_scope, agent.enabled,
                agent.approval_required, agent.max_actions_per_hour, agent.daily_budget_usd,
                agent.model_profile, agent.metadata,
                COALESCE((
                  SELECT jsonb_agg(jsonb_build_object(
                    'permission_key', permission.permission_key,
                    'decision', permission.decision,
                    'scope', permission.scope,
                    'reason', permission.reason
                  ) ORDER BY permission.decision DESC, permission.permission_key)
                  FROM world_agent_permissions permission
                  WHERE permission.agent_id=agent.agent_id
                ), '[]'::jsonb) AS permissions
         FROM world_agent_profiles agent
         WHERE agent.slug=$1 AND agent.is_public=TRUE LIMIT 1`, [slug]
      );
      if (!result.rowCount) return res.status(404).json({ ok: false, error: "الگوی عامل هوشمند پیدا نشد." });
      return res.set("Cache-Control", "public, max-age=60").json({ ok: true, agent: result.rows[0] });
    } catch (error) { return publicError(res, error, "دریافت جزئیات عامل هوشمند ممکن نشد."); }
  });

  router.get("/sources", async (_req, res) => {
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT slug, display_name, source_type, source_url, license_name, license_url,
                attribution_text, access_status, verification_status, license_status,
                geometry_import_allowed, description, metadata, sort_order, updated_at
         FROM world_data_sources WHERE is_public=TRUE
         ORDER BY sort_order, display_name`
      );
      const sources = result.rows;
      return res.set("Cache-Control", "public, max-age=60").json({
        ok: true, sources, count: result.rowCount ?? sources.length,
        importReadyCount: sources.filter(source => source.geometry_import_allowed === true &&
          source.verification_status === "verified" &&
          ["reviewed","inherited"].includes(source.license_status)).length,
        note: "ثبت منبع به‌معنای دریافت یا تأیید همهٔ داده‌های آن نیست؛ وضعیت دسترسی و مجوز هر منبع جداگانه نمایش داده می‌شود."
      });
    } catch (error) { return publicError(res, error, "دریافت دفتر منابع داده ممکن نشد."); }
  });

  router.get("/sources/:slug", async (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!/^[a-z0-9-]{2,100}$/.test(slug)) return res.status(400).json({ ok: false, error: "شناسهٔ منبع معتبر نیست." });
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT slug, display_name, source_type, source_url, license_name, license_url,
                attribution_text, access_status, verification_status, license_status,
                geometry_import_allowed, description, metadata, updated_at
         FROM world_data_sources WHERE slug=$1 AND is_public=TRUE LIMIT 1`, [slug]
      );
      if (!result.rowCount) return res.status(404).json({ ok: false, error: "منبع داده پیدا نشد." });
      return res.set("Cache-Control", "public, max-age=60").json({ ok: true, source: result.rows[0] });
    } catch (error) { return publicError(res, error, "دریافت جزئیات منبع داده ممکن نشد."); }
  });


  router.get("/game/governance", async (_req,res) => {
    if(!ready()) return unavailable(res);
    try {
      const result=await pool.query("SELECT COUNT(*)::int AS active_activities FROM world_game_activities WHERE is_active=TRUE AND verification_mode='shahpar-ai'");
      return res.set("Cache-Control","public, max-age=60").json({
        ok:true,governance:{ownerControlLayer:"Shahpar",engine:"shahpar-central-ai",
          policyVersion:SHAHPAR_GAME_POLICY_VERSION,automaticMissionScoring:true,humanReviewRequired:false,
          thresholds:{minimumConfidence:0.78,minimumRelevance:0.70,minimumEvidenceQuality:0.65,minimumCompositeScore:0.72},
          xpFormula:"floor(baseXp * (0.55 + 0.45 * weightedQuality))",
          maxAward:"mission base XP",lowConfidence:"no XP; resubmit improved evidence",
          activeActivities:result.rows[0]?.active_activities||0,
          financialValue:false,transferability:false,realWorldAuthority:false,externalActions:false,
          ownerApprovalRequiredForPolicyChanges:true},
        note:"شاهپر امتیاز مأموریت‌های مجازی را به‌صورت خودکار ارزیابی می‌کند؛ پول، توکن یا اختیار واقعی ایجاد نمی‌شود."
      });
    } catch(error) { return publicError(res,error,"دریافت سیاست مدیریت شاهپر ممکن نشد."); }
  });

  router.get("/rules/active", async (_req,res) => {
    if(!ready()) return unavailable(res);
    try {
      const result=await pool.query(
        `SELECT r.rule_key,r.title,r.current_version,v.definition,v.change_reason,v.created_at AS effective_since
         FROM world_owner_rules r
         JOIN world_owner_rule_versions v ON v.rule_key=r.rule_key AND v.version=r.current_version
         WHERE r.current_version>0 ORDER BY r.rule_key`
      );
      return res.set("Cache-Control","no-store").json({ok:true,rules:result.rows,
        governance:{mutableBy:"owner-only",publishedVersionsImmutable:true,draftsPrivate:true}});
    } catch(error) { return publicError(res,error,"دریافت قوانین فعال جهان ممکن نشد."); }
  });

  router.get("/game/activities", async (_req,res) => {
    if (!ready()) return unavailable(res);
    try {
      const result=await pool.query(
        `SELECT slug,display_name,domain,system_slug,description,instructions,base_xp,min_level,min_xp,verification_mode,sort_order
         FROM world_game_activities WHERE is_active=TRUE ORDER BY sort_order,display_name`
      );
      return res.set("Cache-Control","public, max-age=60").json({ok:true,activities:result.rows,count:result.rowCount,
        progressionVersion:"suraya-game-progression-v1",
        note:"مأموریت‌ها به حوزه‌های شهری متصل‌اند؛ شاهپر با ارزیابی خودکار و سیاست نسخه‌بندی‌شده XP مجازی را محاسبه می‌کند؛ ارزش مالی ندارد."});
    } catch(error) { return publicError(res,error,"دریافت مأموریت‌های شهر ممکن نشد."); }
  });



  // Public read models for virtual residents and simulated city operations.

  router.get("/game/journey", async (req,res) => {
    if(!ready()) return unavailable(res);
    try{
      const session=await resolveGameSession(req);
      if(!session)return res.status(401).json({ok:false,error:"برای سفر استانی ابتدا وارد شهر آنلاین شوید."});
      await pool.query("INSERT INTO world_game_travel_state(citizen_id,current_region_slug) VALUES($1,'tabriz') ON CONFLICT(citizen_id) DO NOTHING",[session.citizen_id]);
      const [state,destinations]=await Promise.all([
        pool.query("SELECT current.slug,current.display_name,current.region_type,county.slug AS county_slug,county.display_name AS county_name,travel.local_x,travel.local_z,travel.heading,travel.travel_count,travel.last_travel_at FROM world_game_travel_state travel JOIN world_regions current ON current.slug=travel.current_region_slug LEFT JOIN world_regions county ON county.region_id=current.parent_region_id WHERE travel.citizen_id=$1 LIMIT 1",[session.citizen_id]),
        pool.query("SELECT city.slug,city.display_name,county.slug AS county_slug,county.display_name AS county_name,COUNT(DISTINCT resident.resident_id)::int AS virtual_residents,COUNT(DISTINCT facility.facility_id)::int AS service_hubs FROM world_regions city JOIN world_regions county ON county.region_id=city.parent_region_id JOIN world_regions province ON province.region_id=county.parent_region_id LEFT JOIN world_city_residents resident ON resident.home_region_slug=city.slug AND resident.status='active' LEFT JOIN world_city_facilities facility ON facility.region_slug=city.slug AND facility.operating_state='active' WHERE province.slug='east-azerbaijan' AND city.region_type='city' AND city.lifecycle_status='published' GROUP BY city.slug,city.display_name,county.slug,county.display_name ORDER BY city.display_name")
      ]);
      if(!state.rowCount)return res.status(409).json({ok:false,error:"موقعیت فعلی کاراکتر پیدا نشد."});
      return res.set("Cache-Control","no-store").json({ok:true,currentRegion:state.rows[0],destinations:destinations.rows,network:{type:"virtual-hub-network",hub:"tabriz",physicalRoadGeometry:false,measuredDistances:false,estimatedTravelTimes:false,geospatialAccuracy:"schematic-not-a-map",note:"اتصال‌ها مسیرهای بازی هستند؛ مسیر جاده‌ای، فاصله یا زمان واقعی را نشان نمی‌دهند."}});
    }catch(error){return publicError(res,error,"دریافت وضعیت سفر استانی ممکن نشد.");}
  });

  router.post("/game/journey/travel",identityRateLimit,async(req,res)=>{
    if(!ready())return unavailable(res);
    const destinationSlug=typeof req.body?.destinationSlug==="string"?req.body.destinationSlug.trim().toLowerCase():"";
    if(!/^[a-z0-9-]{2,100}$/.test(destinationSlug))return res.status(400).json({ok:false,error:"مقصد سفر معتبر نیست."});
    let client;
    try{
      const session=await resolveGameSession(req);
      if(!session)return res.status(401).json({ok:false,error:"نشست آنلاین معتبر نیست."});
      client=await pool.connect();await client.query("BEGIN");
      await client.query("INSERT INTO world_game_travel_state(citizen_id,current_region_slug) VALUES($1,'tabriz') ON CONFLICT(citizen_id) DO NOTHING",[session.citizen_id]);
      const current=await client.query("SELECT current_region_slug FROM world_game_travel_state WHERE citizen_id=$1 FOR UPDATE",[session.citizen_id]);
      const target=await client.query("SELECT city.slug,city.display_name,county.slug AS county_slug,county.display_name AS county_name FROM world_regions city JOIN world_regions county ON county.region_id=city.parent_region_id JOIN world_regions province ON province.region_id=county.parent_region_id WHERE city.slug=$1 AND city.region_type='city' AND city.lifecycle_status='published' AND county.region_type='county' AND province.slug='east-azerbaijan' LIMIT 1",[destinationSlug]);
      if(!target.rowCount){await client.query("ROLLBACK");return res.status(404).json({ok:false,error:"مقصد در شبکهٔ شهرهای استان ثبت نشده است."});}
      const fromSlug=current.rows[0].current_region_slug;
      if(fromSlug===destinationSlug){await client.query("ROLLBACK");return res.status(409).json({ok:false,error:"کاراکتر هم‌اکنون در همین منطقه است."});}
      const routePath=fromSlug==="tabriz"?["tabriz",destinationSlug]:destinationSlug==="tabriz"?[fromSlug,"tabriz"]:[fromSlug,"tabriz",destinationSlug];
      const routeCheck=await client.query("SELECT COUNT(*)::int AS links FROM world_game_travel_routes WHERE (origin_region_slug=$1 AND destination_region_slug='tabriz') OR (origin_region_slug='tabriz' AND destination_region_slug=$1)",[fromSlug]);
      const targetCheck=destinationSlug==="tabriz"?{rows:[{links:1}]}:await client.query("SELECT COUNT(*)::int AS links FROM world_game_travel_routes WHERE origin_region_slug='tabriz' AND destination_region_slug=$1",[destinationSlug]);
      if((fromSlug!=="tabriz"&&Number(routeCheck.rows[0]?.links)<1)||(destinationSlug!=="tabriz"&&Number(targetCheck.rows[0]?.links)<1)){await client.query("ROLLBACK");return res.status(409).json({ok:false,error:"اتصال مجازی این مسیر هنوز آماده نیست."});}
      const updated=await client.query("UPDATE world_game_travel_state SET current_region_slug=$2,local_x=0,local_z=12,heading=0,travel_count=travel_count+1,last_travel_at=NOW(),updated_at=NOW() WHERE citizen_id=$1 RETURNING current_region_slug,travel_count,last_travel_at",[session.citizen_id,destinationSlug]);
      await client.query("UPDATE world_game_presence SET region_slug=$2,position_x=0,position_z=12,heading=0,last_seen_at=NOW() WHERE citizen_id=$1",[session.citizen_id,destinationSlug]);
      const event=await client.query("INSERT INTO world_game_travel_events(citizen_id,from_region_slug,to_region_slug,route_mode,route_path,route_type) VALUES($1,$2,$3,'virtual-transit',$4::jsonb,'virtual-hub-network') RETURNING travel_event_id,created_at",[session.citizen_id,fromSlug,destinationSlug,JSON.stringify(routePath)]);
      await client.query("COMMIT");
      return res.set("Cache-Control","no-store").json({ok:true,currentRegion:{slug:target.rows[0].slug,name:target.rows[0].display_name,countySlug:target.rows[0].county_slug,countyName:target.rows[0].county_name},travel:{...event.rows[0],fromRegion:fromSlug,toRegion:destinationSlug,routePath,mode:"virtual-transit",physicalDistanceKm:null,estimatedMinutes:null,geospatialAccuracy:"schematic-not-a-map"},state:updated.rows[0],note:"سفر در شبکهٔ مجازی ثبت شد؛ این عملیات جابه‌جایی واقعی یا مسیر جاده‌ای نیست."});
    }catch(error){if(client)await client.query("ROLLBACK").catch(()=>{});return publicError(res,error,"سفر مجازی انجام نشد.");}
    finally{client?.release();}
  });

  router.get("/game/residents", async (req,res) => {
    if (!ready()) return unavailable(res);
    const region=typeof req.query.region==="string"?req.query.region.trim().toLowerCase():"";
    if(region&&!/^[a-z0-9-]{2,100}$/.test(region))return res.status(400).json({ok:false,error:"منطقهٔ شهروندان معتبر نیست."});
    try {
      const result = await pool.query(
        `SELECT resident.slug,resident.display_name,resident.resident_role,resident.profession,
                resident.status,resident.capabilities,resident.daily_schedule,region.display_name AS home_region,
                facility.slug AS facility_slug,facility.display_name AS facility_name,
                active.slug AS work_order_slug,active.title AS current_task,
                active.progress AS task_progress
         FROM world_city_residents resident
         JOIN world_regions region ON region.slug=resident.home_region_slug
         LEFT JOIN world_city_facilities facility ON facility.facility_id=resident.facility_id
         LEFT JOIN LATERAL (
           SELECT work.slug,work.title,work.progress FROM world_city_work_orders work
           WHERE work.assigned_resident_id=resident.resident_id AND work.status='running'
           ORDER BY work.updated_at DESC LIMIT 1
         ) active ON TRUE
         WHERE resident.status<>'paused' AND ($1::text='' OR resident.home_region_slug=$1)
         ORDER BY facility.display_name,resident.display_name LIMIT 250`,[region]
      );
      return res.set("Cache-Control","public, max-age=15").json({
        ok:true,residents:result.rows,count:result.rowCount,
        simulationOnly:true,realWorldIdentity:false,
        note:"این‌ها شهروندان مجازی شبیه‌سازی هستند؛ هویت انسانی یا اشتغال واقعی ندارند."
      });
    } catch(error) { return publicError(res,error,"دریافت شهروندان مجازی ممکن نشد."); }
  });

  router.get("/game/industry", async (req,res) => {
    if (!ready()) return unavailable(res);
    const region=typeof req.query.region==="string"?req.query.region.trim().toLowerCase():"";
    if(region&&!/^[a-z0-9-]{2,100}$/.test(region))return res.status(400).json({ok:false,error:"منطقهٔ صنعت معتبر نیست."});
    try {
      const [facilities,orders,control] = await Promise.all([
        pool.query(
          `SELECT facility.slug,facility.display_name,facility.facility_type,facility.description,
                  facility.operating_state,region.display_name AS region_name,
                  COUNT(DISTINCT resident.resident_id)::int AS resident_count
           FROM world_city_facilities facility
           JOIN world_regions region ON region.slug=facility.region_slug
           LEFT JOIN world_city_residents resident ON resident.facility_id=facility.facility_id AND resident.status='active'
           WHERE ($1::text='' OR facility.region_slug=$1)
           GROUP BY facility.facility_id,region.display_name
           ORDER BY facility.facility_type,facility.display_name`,[region]
        ),
        pool.query(
          `SELECT work.slug,work.title,work.task_type,work.required_role,work.priority,
                  work.status,work.progress,facility.display_name AS facility_name,
                  resident.display_name AS assigned_resident
           FROM world_city_work_orders work
           JOIN world_city_facilities facility ON facility.facility_id=work.facility_id
           LEFT JOIN world_city_residents resident ON resident.resident_id=work.assigned_resident_id
           WHERE ($1::text='' OR facility.region_slug=$1)
           ORDER BY CASE work.status WHEN 'running' THEN 1 WHEN 'queued' THEN 2 WHEN 'completed' THEN 3 ELSE 4 END,
                    work.priority DESC,work.title LIMIT 250`,[region]
        ),
        pool.query("SELECT enabled,autonomy_mode,tick_interval_seconds,last_tick_at FROM world_city_simulation_control WHERE control_id=1")
      ]);
      const stats = orders.rows.reduce((out,order) => {
        out[order.status]=(out[order.status]||0)+1; return out;
      },{});
      return res.set("Cache-Control","no-store").json({
        ok:true,facilities:facilities.rows,workOrders:orders.rows,
        control:control.rows[0]||{enabled:false,autonomy_mode:"disabled"},
        stats,simulationOnly:true,realWorldControl:false,
        note:"پیشرفت کارها در محیط مجازی و با قواعد محدود انجام می‌شود؛ هیچ ماشین، کارخانه یا خدمت واقعی کنترل نمی‌شود."
      });
    } catch(error) { return publicError(res,error,"دریافت وضعیت صنعت مجازی ممکن نشد."); }
  });

  // Personal homesteads are persistent, private, non-transferable game spaces.
  router.get("/game/homestead", async (req,res) => {
    if (!ready()) return unavailable(res);
    try {
      const session = await resolveGameSession(req);
      if (!session) return res.status(401).json({ok:false,error:"برای مشاهده فضای شخصی ابتدا وارد شهر شوید."});
      const [catalog, placed] = await Promise.all([
        pool.query("SELECT slug,display_name,description,category,unlock_level,sort_order FROM world_game_building_catalog WHERE is_active=TRUE ORDER BY sort_order,display_name"),
        pool.query("SELECT building_id,asset_slug,slot_no,placed_at FROM world_game_homestead_buildings WHERE citizen_id=$1 ORDER BY slot_no",[session.citizen_id])
      ]);
      return res.set("Cache-Control","no-store").json({ok:true,homestead:{owner:session.public_id,slotLimit:5,buildings:placed.rows,catalog:catalog.rows},financialValue:false,transferability:false});
    } catch(error) { return publicError(res,error,"دریافت فضای شخصی شهروند ممکن نشد."); }
  });

  router.post("/game/homestead/place", identityRateLimit, async (req,res) => {
    if (!ready()) return unavailable(res);
    const assetSlug=typeof req.body?.assetSlug==="string"?req.body.assetSlug.trim().toLowerCase():"";
    const slotNo=Number(req.body?.slotNo);
    if (!/^[a-z0-9-]{2,60}$/.test(assetSlug) || !Number.isInteger(slotNo) || slotNo<1 || slotNo>5)
      return res.status(400).json({ok:false,error:"نوع سازه یا جایگاه انتخاب‌شده معتبر نیست."});
    let client;
    try {
      client=await pool.connect(); await client.query("BEGIN");
      const session=await resolveGameSession(req);
      if(!session){await client.query("ROLLBACK");return res.status(401).json({ok:false,error:"نشست معتبر نیست؛ دوباره وارد شهر شوید."});}
      const catalog=await client.query("SELECT slug,display_name,unlock_level FROM world_game_building_catalog WHERE slug=$1 AND is_active=TRUE",[assetSlug]);
      if(!catalog.rowCount){await client.query("ROLLBACK");return res.status(404).json({ok:false,error:"این سازه در فهرست جهان وجود ندارد."});}
      const level=await client.query("SELECT level FROM world_game_characters WHERE citizen_id=$1 FOR UPDATE",[session.citizen_id]);
      if(!level.rowCount || level.rows[0].level<catalog.rows[0].unlock_level){await client.query("ROLLBACK");return res.status(403).json({ok:false,error:"برای بازکردن این سازه باید سطح کاراکتر بالاتر برود."});}
      const inserted=await client.query("INSERT INTO world_game_homestead_buildings(citizen_id,asset_slug,slot_no) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING building_id,asset_slug,slot_no,placed_at",[session.citizen_id,assetSlug,slotNo]);
      if(!inserted.rowCount){await client.query("ROLLBACK");return res.status(409).json({ok:false,error:"این جایگاه قبلاً استفاده شده است یا سازه تکراری است."});}
      await appendIdentityAudit(client,"game.homestead.building_placed",session.citizen_id,{assetSlug,slotNo,financialValue:false,transferable:false});
      await client.query("COMMIT");
      return res.status(201).set("Cache-Control","no-store").json({ok:true,building:inserted.rows[0],note:"سازه در فضای شخصی شما ذخیره شد؛ این دارایی فقط مجازی و غیرقابل انتقال است."});
    } catch(error) {
      if(client) await client.query("ROLLBACK").catch(()=>{});
      return publicError(res,error,"ساخت سازه در فضای شخصی ناموفق بود.");
    } finally { client?.release(); }
  });

  async function settleWorkshopJobs(client,citizenId){
    const due=await client.query(
      `UPDATE world_game_crafting_jobs SET status='completed',completed_at=NOW()
       WHERE citizen_id=$1 AND status='crafting' AND completes_at<=NOW()
       RETURNING job_id,tool_slug`,[citizenId]);
    for(const job of due.rows){
      await client.query(
        `INSERT INTO world_game_inventory(citizen_id,tool_slug,quantity,source_job_id)
         VALUES($1,$2,1,$3) ON CONFLICT(citizen_id,tool_slug) DO NOTHING`,
        [citizenId,job.tool_slug,job.job_id]);
    }
    return due.rows.length;
  }

  router.get("/game/workshop",async(req,res)=>{
    if(!ready())return unavailable(res);
    let client;
    try{
      const session=await resolveGameSession(req);
      if(!session)return res.status(401).json({ok:false,error:"برای ورود به کارگاه ابتدا وارد جهان شو."});
      client=await pool.connect();await client.query("BEGIN");
      const completed=await settleWorkshopJobs(client,session.citizen_id);
      const [catalog,inventory,jobs,character,clock]=await Promise.all([
        client.query("SELECT slug,display_name,description,category,unlock_level,craft_duration_seconds,sort_order FROM world_game_tool_catalog WHERE is_active=TRUE ORDER BY sort_order,display_name"),
        client.query("SELECT inventory.tool_slug,inventory.quantity,inventory.acquired_at,catalog.display_name,catalog.description,catalog.category FROM world_game_inventory inventory JOIN world_game_tool_catalog catalog ON catalog.slug=inventory.tool_slug WHERE inventory.citizen_id=$1 ORDER BY catalog.sort_order",[session.citizen_id]),
        client.query("SELECT job.job_id,job.tool_slug,catalog.display_name,job.status,job.started_at,job.completes_at,job.completed_at,GREATEST(0,CEIL(EXTRACT(EPOCH FROM (job.completes_at-NOW()))))::int AS seconds_remaining FROM world_game_crafting_jobs job JOIN world_game_tool_catalog catalog ON catalog.slug=job.tool_slug WHERE job.citizen_id=$1 ORDER BY job.created_at DESC LIMIT 30",[session.citizen_id]),
        client.query("SELECT level,total_xp,skill_points FROM world_game_characters WHERE citizen_id=$1",[session.citizen_id]),
        client.query("SELECT NOW() AS server_now")
      ]);
      await client.query("COMMIT");
      return res.set("Cache-Control","no-store").json({ok:true,catalog:catalog.rows,inventory:inventory.rows,jobs:jobs.rows,character:character.rows[0]||null,serverNow:clock.rows[0].server_now,completedJobs:completed,clockRate:"1-to-1-wall-clock",financialValue:false,paidAcceleration:false});
    }catch(error){if(client)await client.query("ROLLBACK").catch(()=>{});return publicError(res,error,"دریافت وضعیت کارگاه ناموفق بود.");}
    finally{client?.release();}
  });

  router.post("/game/workshop/craft",identityRateLimit,async(req,res)=>{
    if(!ready())return unavailable(res);
    const toolSlug=typeof req.body?.toolSlug==="string"?req.body.toolSlug.trim().toLowerCase():"";
    if(!/^[a-z0-9-]{2,60}$/.test(toolSlug))return res.status(400).json({ok:false,error:"ابزار انتخاب‌شده معتبر نیست."});
    let client;
    try{
      client=await pool.connect();await client.query("BEGIN");
      const session=await resolveGameSession(req);
      if(!session){await client.query("ROLLBACK");return res.status(401).json({ok:false,error:"نشست معتبر نیست؛ دوباره وارد جهان شو."});}
      await settleWorkshopJobs(client,session.citizen_id);
      const [tool,character,owned,active]=await Promise.all([
        client.query("SELECT slug,display_name,unlock_level,craft_duration_seconds FROM world_game_tool_catalog WHERE slug=$1 AND is_active=TRUE FOR SHARE",[toolSlug]),
        client.query("SELECT level FROM world_game_characters WHERE citizen_id=$1 FOR UPDATE",[session.citizen_id]),
        client.query("SELECT inventory_id FROM world_game_inventory WHERE citizen_id=$1 AND tool_slug=$2",[session.citizen_id,toolSlug]),
        client.query("SELECT job_id FROM world_game_crafting_jobs WHERE citizen_id=$1 AND tool_slug=$2 AND status='crafting' LIMIT 1",[session.citizen_id,toolSlug])
      ]);
      if(!tool.rowCount){await client.query("ROLLBACK");return res.status(404).json({ok:false,error:"این ابزار در فهرست کارگاه وجود ندارد."});}
      if(!character.rowCount||Number(character.rows[0].level)<Number(tool.rows[0].unlock_level)){await client.query("ROLLBACK");return res.status(403).json({ok:false,error:"برای ساخت این ابزار باید سطح کاراکتر بالاتر برود."});}
      if(owned.rowCount){await client.query("ROLLBACK");return res.status(409).json({ok:false,error:"این ابزار قبلاً در انبار شما ثبت شده است."});}
      if(active.rowCount){await client.query("ROLLBACK");return res.status(409).json({ok:false,error:"ساخت این ابزار از قبل در جریان است."});}
      const job=await client.query(
        `INSERT INTO world_game_crafting_jobs(job_id,citizen_id,tool_slug,completes_at)
         VALUES($1,$2,$3,NOW()+make_interval(secs=>$4::double precision))
         RETURNING job_id,tool_slug,status,started_at,completes_at`,
        [randomUUID(),session.citizen_id,toolSlug,Number(tool.rows[0].craft_duration_seconds)]);
      await appendIdentityAudit(client,"game.workshop.crafting_started",session.citizen_id,{toolSlug,durationSeconds:Number(tool.rows[0].craft_duration_seconds),financialValue:false});
      await client.query("COMMIT");
      return res.status(201).set("Cache-Control","no-store").json({ok:true,job:job.rows[0],displayName:tool.rows[0].display_name,clockRate:"1-to-1-wall-clock",note:"زمان ساخت با ساعت واقعی جهان پیش می‌رود؛ پرداخت یا شتاب‌دهی مالی فعال نیست."});
    }catch(error){if(client)await client.query("ROLLBACK").catch(()=>{});return publicError(res,error,"شروع ساخت ابزار ناموفق بود.");}
    finally{client?.release();}
  });

  router.get("/game/businesses",async(req,res)=>{
    if(!ready())return unavailable(res);
    try{
      const session=await resolveGameSession(req);
      if(!session)return res.status(401).json({ok:false,error:"برای مشاهده کسب‌وکار ابتدا وارد جهان شو."});
      const [business,inventory]=await Promise.all([
        pool.query("SELECT business_id,business_name,business_type,status,created_at,updated_at,metadata FROM world_game_businesses WHERE citizen_id=$1 LIMIT 1",[session.citizen_id]),
        pool.query("SELECT tool_slug,quantity FROM world_game_inventory WHERE citizen_id=$1",[session.citizen_id])
      ]);
      return res.set("Cache-Control","no-store").json({ok:true,business:business.rows[0]||null,inventory:inventory.rows,simulationOnly:true,realWorldRevenue:false,financialValue:false});
    }catch(error){return publicError(res,error,"دریافت کسب‌وکار مجازی ناموفق بود.");}
  });

  router.post("/game/businesses",identityRateLimit,async(req,res)=>{
    if(!ready())return unavailable(res);
    const businessName=typeof req.body?.businessName==="string"?req.body.businessName.trim():"";
    const businessType=typeof req.body?.businessType==="string"?req.body.businessType.trim().toLowerCase():"";
    const requiredTools={retail:"retail-kiosk",workshop:"workbench",delivery:"delivery-cart",creative:"digital-camera",production:"small-production-machine"};
    const requiredLevels={retail:7,workshop:4,delivery:5,creative:3,production:9};
    if(businessName.length<2||businessName.length>80||/[<>]/.test(businessName)||!Object.hasOwn(requiredTools,businessType))
      return res.status(400).json({ok:false,error:"نام یا نوع کسب‌وکار معتبر نیست."});
    let client;
    try{
      client=await pool.connect();await client.query("BEGIN");
      const session=await resolveGameSession(req);
      if(!session){await client.query("ROLLBACK");return res.status(401).json({ok:false,error:"نشست معتبر نیست؛ دوباره وارد جهان شو."});}
      const character=await client.query("SELECT level FROM world_game_characters WHERE citizen_id=$1 FOR UPDATE",[session.citizen_id]);
      if(!character.rowCount||Number(character.rows[0].level)<requiredLevels[businessType]){await client.query("ROLLBACK");return res.status(403).json({ok:false,error:"سطح کاراکتر برای راه‌اندازی این نوع کسب‌وکار کافی نیست."});}
      const tool=await client.query("SELECT quantity FROM world_game_inventory WHERE citizen_id=$1 AND tool_slug=$2",[session.citizen_id,requiredTools[businessType]]);
      if(!tool.rowCount||Number(tool.rows[0].quantity)<1){await client.query("ROLLBACK");return res.status(403).json({ok:false,error:"ابزار لازم را ابتدا در کارگاه بساز و دریافت کن."});}
      const inserted=await client.query(
        `INSERT INTO world_game_businesses(business_id,citizen_id,business_name,business_type)
         VALUES($1,$2,$3,$4) RETURNING business_id,business_name,business_type,status,created_at`,
        [randomUUID(),session.citizen_id,businessName,businessType]);
      await appendIdentityAudit(client,"game.business.created",session.citizen_id,{businessType,requiredTool:requiredTools[businessType],financialValue:false,realWorldRevenue:false});
      await client.query("COMMIT");
      return res.status(201).set("Cache-Control","no-store").json({ok:true,business:inserted.rows[0],simulationOnly:true,realWorldRevenue:false,financialValue:false,note:"کسب‌وکار در محیط آموزشی مجازی ساخته شد؛ درآمد واقعی یا پرداخت به آن متصل نیست."});
    }catch(error){if(client)await client.query("ROLLBACK").catch(()=>{});if(error?.code==="23505")return res.status(409).json({ok:false,error:"برای هر شهروند فعلاً فقط یک کسب‌وکار مجازی قابل ثبت است."});return publicError(res,error,"راه‌اندازی کسب‌وکار مجازی ناموفق بود.");}
    finally{client?.release();}
  });

  router.get("/game/status",async(_req,res)=>{
    if(!ready()) return unavailable(res);
    try{
      const [activities,characters,claims,xp]=await Promise.all([
        pool.query("SELECT COUNT(*)::int AS count FROM world_game_activities WHERE is_active=TRUE"),
        pool.query("SELECT COUNT(*)::int AS count FROM world_game_characters"),
        pool.query("SELECT review_status,COUNT(*)::int AS count FROM world_game_activity_claims GROUP BY review_status"),
        pool.query("SELECT COALESCE(SUM(total_xp),0)::bigint AS total FROM world_game_characters")
      ]);
      return res.set("Cache-Control","no-store").json({
        ok:true,counts:{activeActivities:activities.rows[0]?.count||0,characters:characters.rows[0]?.count||0,
          pendingClaims:claims.rows.find(x=>x.review_status==="pending")?.count||0,
          approvedClaims:claims.rows.find(x=>x.review_status==="approved")?.count||0,
          totalVirtualXp:Number(xp.rows[0]?.total||0)},
        financialValue:false,transferability:false,realMunicipalBenefits:false,autonomousActions:false,
        note:"این آمار فقط پیشرفت مجازی بازی را توصیف می‌کند؛ XP پول یا دارایی قابل انتقال نیست."
      });
    }catch(error){return publicError(res,error,"گزارش وضعیت بازی شهری ممکن نشد.");}
  });

  router.post("/game/character", identityRateLimit, async (req,res) => {
    if(!ready()) return unavailable(res);
    const challengeId=String(req.body?.challengeId||"").toLowerCase();
    const proof=validChallengeInput(req.body?.challenge,req.body?.signature);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(challengeId)||!proof)
      return res.status(400).json({ok:false,error:"چالش یا امضای هویت معتبر نیست."});
    let client;
    try {
      client=await pool.connect(); await client.query("BEGIN");
      const match=await client.query(
        `SELECT challenge.key_fingerprint,challenge.challenge_hash,citizen.citizen_id,citizen.public_id,citizen.public_alias,citizen.public_key
         FROM world_identity_challenges challenge JOIN world_citizens citizen ON citizen.key_fingerprint=challenge.key_fingerprint
         WHERE challenge.challenge_id=$1 AND challenge.purpose='game-profile' AND challenge.consumed_at IS NULL
           AND challenge.expires_at>NOW() AND citizen.account_status='active'
         FOR UPDATE OF challenge,citizen`,[challengeId]);
      if(!match.rowCount||match.rows[0].challenge_hash.trim()!==proof.challengeHash){
        await client.query("ROLLBACK"); return res.status(401).json({ok:false,error:"چالش ورود به شهر نامعتبر یا منقضی است."});
      }
      const citizen=match.rows[0],key=parseEd25519PublicKey(citizen.public_key);
      if(!key||key.fingerprint!==citizen.key_fingerprint.trim()||
        !verifySignature(null,identityProofMessage(proof.challengeBytes,"game-profile",{}),key.key,proof.signatureBytes)){
        await client.query("ROLLBACK"); return res.status(401).json({ok:false,error:"امضای ورود به شهر معتبر نیست."});
      }
      const result=await client.query(
        `SELECT character.character_name,character.archetype,character.city_role,character.total_xp,character.level,character.skill_points,
                citizen.public_id,citizen.public_alias,
                COALESCE((SELECT json_agg(json_build_object('activity_slug',claim.activity_slug,'review_status',claim.review_status,'xp_awarded',claim.xp_awarded,'reviewer_note',claim.reviewer_note,'created_at',claim.created_at) ORDER BY claim.created_at DESC)
                  FROM world_game_activity_claims claim WHERE claim.citizen_id=citizen.citizen_id),'[]'::json) AS claims
         FROM world_game_characters character JOIN world_citizens citizen ON citizen.citizen_id=character.citizen_id
         WHERE character.citizen_id=$1 LIMIT 1`,[citizen.citizen_id]);
      await client.query("UPDATE world_identity_challenges SET consumed_at=NOW() WHERE challenge_id=$1",[challengeId]);
      await client.query("COMMIT");
      const row=result.rows[0];
      return res.set("Cache-Control","no-store").json({ok:true,character:{...row,progress:progressionFor(Number(row.total_xp))}});
    } catch(error) {
      if(client) await client.query("ROLLBACK").catch(()=>{});
      return publicError(res,error,"ورود به کاراکتر شهر ناموفق بود.");
    } finally { client?.release(); }
  });

  router.get("/game/profiles/:publicId", async (req,res) => {
    if(!ready()) return unavailable(res);
    const publicId=typeof req.params.publicId==="string"?req.params.publicId.trim():"";
    if(!/^[A-Za-z0-9_-]{3,100}$/.test(publicId))return res.status(400).json({ok:false,error:"شناسهٔ عمومی پروفایل معتبر نیست."});
    try {
      const result=await pool.query(
        `SELECT profile.display_name,profile.biography,profile.avatar_style,profile.body_style,profile.hair_style,
                profile.hair_color,profile.outfit_style,profile.outfit_color,profile.accent_color,
                profile.companion_style,profile.banner_style,profile.profile_preferences,
                character.level,character.city_role,citizen.public_id,citizen.citizen_id
         FROM world_game_character_profiles profile
         JOIN world_game_characters character ON character.citizen_id=profile.citizen_id
         JOIN world_citizens citizen ON citizen.citizen_id=profile.citizen_id
         WHERE citizen.public_id=$1 AND citizen.account_status='active'
           AND profile.profile_visibility='public' LIMIT 1`,[publicId]);
      if(!result.rowCount)return res.status(404).json({ok:false,error:"پروفایل عمومی پیدا نشد یا مالک نمایش عمومی را فعال نکرده است."});
      const p=result.rows[0],prefs=p.profile_preferences||{};
      const allowedCharacterFaceModifiers=new Set(["eyes/eye-scale","nose/nose-scale-horiz","chin/chin-width","chin/chin-prominent","cheek/cheek-bones","mouth/mouth-scale-horiz"]);
function sanitizeCharacterFaceModifiers(value){if(!value||typeof value!=="object"||Array.isArray(value))return{};return Object.fromEntries(Object.entries(value).filter(([key,amount])=>allowedCharacterFaceModifiers.has(key)&&typeof amount==="number"&&Number.isFinite(amount)&&amount>=-1&&amount<=1));}
const publicProfile={display_name:p.display_name,biography:p.biography,avatar_style:p.avatar_style,body_style:p.body_style,
        hair_style:p.hair_style,hair_color:p.hair_color,outfit_style:p.outfit_style,outfit_color:p.outfit_color,
        accent_color:p.accent_color,companion_style:p.companion_style,banner_style:p.banner_style,
        level:p.level,city_role:p.city_role,public_id:p.public_id,preferences:{faceSeed:Number(prefs.faceSeed??1),characterGender:[0,1].includes(Number(prefs.characterGender))?Number(prefs.characterGender):1,characterAgeYears:Number.isInteger(Number(prefs.characterAgeYears))&&Number(prefs.characterAgeYears)>=18&&Number(prefs.characterAgeYears)<=90?Number(prefs.characterAgeYears):25,characterEyeColor:["blue","bluegreen","brown","darkbrown","blackbrown","brownlight","deepblue","green","grey","ice","lightblue"].includes(prefs.characterEyeColor)?prefs.characterEyeColor:"darkbrown",characterSkinTint:["#ffffff","#f0d7b8","#d9b08c","#b98158","#805437","#553321"].includes(prefs.characterSkinTint)?prefs.characterSkinTint:"#ffffff",characterFacialHair:[0,1].includes(Number(prefs.characterGender))&&Number(prefs.characterGender)===1&&["none","stubble","mustache","mustache_stubble","goatee","short_beard","full_beard","long_beard"].includes(prefs.characterFacialHair)?prefs.characterFacialHair:"none",characterAccessory:["none","helmet","open_face_helmet","visor","goggles","watch","tactical_vest","reflective_vest","gloves","sport_gloves","apron","headphones","camera","stethoscope","police_badge","medical_emblem","earpiece","sunglasses","beret","utility_belt"].includes(prefs.characterAccessory)?prefs.characterAccessory:"none",characterFaceModifiers:sanitizeCharacterFaceModifiers(prefs.characterFaceModifiers)}};
      if(prefs.showAchievements===true){
        const claims=await pool.query("SELECT COUNT(*)::int AS completed FROM world_game_activity_claims WHERE citizen_id=$1 AND review_status='approved'",[p.citizen_id]);
        publicProfile.completed_missions=claims.rows[0]?.completed||0;
      }
      if(prefs.showActivity===true){
        publicProfile.showcase={
          motto:typeof prefs.profileMotto==="string"?prefs.profileMotto:"",
          featuredScenario:typeof prefs.featuredScenario==="string"?prefs.featuredScenario:"exploration",
          preferredTeamRole:typeof prefs.preferredTeamRole==="string"?prefs.preferredTeamRole:"scout",
          playstyle:typeof prefs.playstyle==="string"?prefs.playstyle:"balanced"
        };
      }
      return res.set("Cache-Control","public, max-age=60").json({ok:true,profile:publicProfile});
    } catch(error) { return publicError(res,error,"دریافت پروفایل عمومی ممکن نشد."); }
  });

  router.get("/game/profile", async (req,res) => {
    if(!ready()) return unavailable(res);
    try {
      const session=await resolveGameSession(req);
      if(!session) return res.status(401).json({ok:false,error:"برای مشاهده پروفایل وارد شهر شوید."});
      const defaults=characterProfileDefaults(session.character_name);
      await pool.query(
        `INSERT INTO world_game_character_profiles(citizen_id,display_name)
         VALUES($1,$2) ON CONFLICT(citizen_id) DO NOTHING`,[session.citizen_id,defaults.displayName]);
      const result=await pool.query(
        `SELECT profile.display_name,profile.biography,profile.avatar_style,profile.body_style,
                profile.hair_style,profile.hair_color,profile.outfit_style,profile.outfit_color,
                profile.accent_color,profile.companion_style,profile.banner_style,
                profile.profile_visibility,profile.profile_preferences,profile.created_at,profile.updated_at,citizen.public_id,
                character.character_name,character.archetype,character.city_role,character.level,
                character.total_xp,character.skill_points,
                (SELECT COUNT(*)::int FROM world_game_activity_claims claim WHERE claim.citizen_id=character.citizen_id AND claim.review_status='approved') AS completed_missions,
                (SELECT COUNT(*)::int FROM world_game_activity_claims claim WHERE claim.citizen_id=character.citizen_id AND claim.review_status='pending') AS pending_missions,
                (SELECT COUNT(*)::int FROM world_game_homestead_buildings building WHERE building.citizen_id=character.citizen_id) AS placed_buildings
         FROM world_game_character_profiles profile
         JOIN world_game_characters character ON character.citizen_id=profile.citizen_id
         JOIN world_citizens citizen ON citizen.citizen_id=profile.citizen_id
         WHERE profile.citizen_id=$1 LIMIT 1`,[session.citizen_id]);
      return res.set("Cache-Control","no-store").json({ok:true,profile:result.rows[0],progress:progressionFor(Number(result.rows[0].total_xp)),
        privacy:{visibility:result.rows[0].profile_visibility,publicByDefault:false}});
    } catch(error) { return publicError(res,error,"دریافت پروفایل شهروند ممکن نشد."); }
  });

  router.get("/game/career-pathways", async (req,res) => {
    if(!ready()) return unavailable(res);
    try {
      const session=await resolveGameSession(req);
      if(!session) return res.status(401).json({ok:false,error:"برای مشاهدهٔ مسیرهای مهارتی وارد شهر شوید."});
      const result=await pool.query(
        `SELECT character.level,character.total_xp,profile.profile_preferences
         FROM world_game_characters character
         LEFT JOIN world_game_character_profiles profile ON profile.citizen_id=character.citizen_id
         WHERE character.citizen_id=$1 LIMIT 1`,[session.citizen_id]);
      if(!result.rowCount)return res.status(404).json({ok:false,error:"کاراکتر شهروند پیدا نشد."});
      const row=result.rows[0],preferences=row.profile_preferences||{};
      const approved=await pool.query(
        "SELECT DISTINCT activity_slug FROM world_game_activity_claims WHERE citizen_id=$1 AND review_status='approved'",
        [session.citizen_id]);
      const catalog=listCareerPathways({
        interests:Array.isArray(preferences.careerInterests)?preferences.careerInterests:[],
        level:Number(row.level)||1,totalXp:Number(row.total_xp)||0,
        completedActivitySlugs:approved.rows.map(item=>item.activity_slug)
      });
      return res.set("Cache-Control","no-store").json({
        ok:true,...catalog,player:{level:Number(row.level)||1,totalXp:Number(row.total_xp)||0},
        policy:{completionRequiresVerifiedMission:true,shahparEvaluatesMissionEvidence:true,
          lockedSkillsAreNotOwned:true,financialValue:false,transferability:false},
        note:"وضعیت available فقط به معنی مجاز بودن شروع آموزش است؛ هیچ مهارتی تا تکمیل مأموریت معتبر و ارزیابی شاهپر کامل محسوب نمی‌شود."
      });
    } catch(error) { return publicError(res,error,"دریافت درخت مهارت‌ها ممکن نشد."); }
  });

  router.get("/game/skill-credentials", async (req,res) => {
    if(!ready()) return unavailable(res);
    try {
      const session=await resolveGameSession(req);
      if(!session) return res.status(401).json({ok:false,error:"برای مشاهدهٔ سوابق مهارتی وارد حساب شهروندی شوید."});
      const result=await pool.query(
        `SELECT credential.credential_id,credential.skill_key,credential.career_path,
                credential.pathway_stage,credential.policy_version,credential.issued_at,
                revocation.reason AS revocation_reason,revocation.created_at AS revoked_at
         FROM world_skill_credentials credential
         LEFT JOIN world_skill_credential_revocations revocation
           ON revocation.credential_id=credential.credential_id
         WHERE credential.citizen_id=$1
         ORDER BY credential.issued_at DESC,credential.credential_id`,
        [session.citizen_id]);
      return res.set("Cache-Control","no-store").json({
        ok:true,credentials:result.rows.map(row=>({
          id:row.credential_id,skillKey:row.skill_key,careerPath:row.career_path,
          pathwayStage:Number(row.pathway_stage),policyVersion:row.policy_version,
          issuedAt:row.issued_at,status:row.revoked_at?"revoked":"active",
          revocationReason:row.revocation_reason||null,revokedAt:row.revoked_at||null
        })),
        policy:{officialAccreditation:false,financialValue:false,transferability:false},
        note:"این سوابق فقط پیشرفت آموزشی تأییدشده در جهان ثریا را نشان می‌دهند و مدرک رسمی یا مجوز حرفه‌ای نیستند."
      });
    } catch(error) { return publicError(res,error,"دریافت سوابق مهارتی ناموفق بود."); }
  });

  router.patch("/game/profile", identityRateLimit, async (req,res) => {
    if(!ready()) return unavailable(res);
    let profile;
    try { profile=validateCharacterProfile(req.body || {}); }
    catch(error) { return res.status(400).json({ok:false,error:error.message}); }
    let client;
    try {
      const session=await resolveGameSession(req);
      if(!session) return res.status(401).json({ok:false,error:"نشست معتبر نیست؛ دوباره وارد شهر شوید."});
      client=await pool.connect(); await client.query("BEGIN");
      const updated=await client.query(
        `INSERT INTO world_game_character_profiles
          (citizen_id,display_name,biography,avatar_style,body_style,hair_style,hair_color,
           outfit_style,outfit_color,accent_color,companion_style,banner_style,profile_visibility,profile_preferences,updated_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,NOW())
         ON CONFLICT(citizen_id) DO UPDATE SET
          display_name=EXCLUDED.display_name,biography=EXCLUDED.biography,avatar_style=EXCLUDED.avatar_style,
          body_style=EXCLUDED.body_style,hair_style=EXCLUDED.hair_style,hair_color=EXCLUDED.hair_color,
          outfit_style=EXCLUDED.outfit_style,outfit_color=EXCLUDED.outfit_color,accent_color=EXCLUDED.accent_color,
          companion_style=EXCLUDED.companion_style,banner_style=EXCLUDED.banner_style,
          profile_visibility=EXCLUDED.profile_visibility,profile_preferences=EXCLUDED.profile_preferences,updated_at=NOW()
         RETURNING display_name,biography,avatar_style,body_style,hair_style,hair_color,outfit_style,
          outfit_color,accent_color,companion_style,banner_style,profile_visibility,profile_preferences,updated_at`,
        [session.citizen_id,profile.displayName,profile.biography,profile.avatarStyle,profile.bodyStyle,
         profile.hairStyle,profile.hairColor,profile.outfitStyle,profile.outfitColor,profile.accentColor,
         profile.companionStyle,profile.bannerStyle,profile.profileVisibility,JSON.stringify(profile.preferences)]);
      await client.query("UPDATE world_game_characters SET character_name=$2,updated_at=NOW() WHERE citizen_id=$1",[session.citizen_id,profile.displayName]);
      await appendIdentityAudit(client,"game.character_profile.updated",session.citizen_id,{
        avatarStyle:profile.avatarStyle,outfitStyle:profile.outfitStyle,companionStyle:profile.companionStyle,
        profileVisibility:profile.profileVisibility
      });
      await client.query("COMMIT");
      return res.set("Cache-Control","no-store").json({ok:true,profile:updated.rows[0],note:"ظاهر و تنظیمات پروفایل ذخیره شد؛ تغییرات فقط در جهان مجازی معتبرند."});
    } catch(error) {
      if(client) await client.query("ROLLBACK").catch(()=>{});
      return publicError(res,error,"ذخیره پروفایل شهروند ناموفق بود.");
    } finally { client?.release(); }
  });

  router.post("/game/activities/claim",identityRateLimit,async(req,res)=>{
    if(!ready()) return unavailable(res);
    const challengeId=String(req.body?.challengeId||"").toLowerCase();
    const proof=validChallengeInput(req.body?.challenge,req.body?.signature);
    const activitySlug=typeof req.body?.activitySlug==="string"?req.body.activitySlug.trim().toLowerCase():"";
    const evidenceText=typeof req.body?.evidenceText==="string"?req.body.evidenceText.trim():"";
    const evidenceUrl=typeof req.body?.evidenceUrl==="string"&&req.body.evidenceUrl.trim()?req.body.evidenceUrl.trim():null;
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(challengeId)||!proof)
      return res.status(400).json({ok:false,error:"چالش یا امضای هویت معتبر نیست."});
    if(!/^[a-z0-9-]{2,80}$/.test(activitySlug)||evidenceText.length<40||evidenceText.length>2000)
      return res.status(400).json({ok:false,error:"شناسه مأموریت یا شرح فعالیت معتبر نیست."});
    if(evidenceUrl){try{const u=new URL(evidenceUrl);if(u.protocol!=="https:"||!u.hostname||u.username||u.password||evidenceUrl.length>2048)throw new Error("invalid");}catch{return res.status(400).json({ok:false,error:"مدرک باید یک پیوند HTTPS معتبر باشد."});}}
    let client;
    try{
      client=await pool.connect();await client.query("BEGIN");
      const match=await client.query(
        `SELECT challenge.key_fingerprint,challenge.challenge_hash,citizen.citizen_id,citizen.public_id,citizen.public_key
         FROM world_identity_challenges challenge JOIN world_citizens citizen ON citizen.key_fingerprint=challenge.key_fingerprint
         WHERE challenge.challenge_id=$1 AND challenge.purpose='game-activity' AND challenge.consumed_at IS NULL
           AND challenge.expires_at>NOW() AND citizen.account_status='active'
         FOR UPDATE OF challenge,citizen`,[challengeId]);
      if(!match.rowCount||match.rows[0].challenge_hash.trim()!==proof.challengeHash){
        await client.query("ROLLBACK");return res.status(401).json({ok:false,error:"چالش مأموریت نامعتبر یا منقضی است."});
      }
      const citizen=match.rows[0],key=parseEd25519PublicKey(citizen.public_key);
      if(!key||key.fingerprint!==citizen.key_fingerprint.trim()||
        !verifySignature(null,identityProofMessage(proof.challengeBytes,"game-activity",{activitySlug,evidenceText,evidenceUrl}),key.key,proof.signatureBytes)){
        await client.query("ROLLBACK");return res.status(401).json({ok:false,error:"امضای مأموریت معتبر نیست."});
      }
      const activity=await client.query("SELECT slug,display_name,description,instructions,base_xp,min_level,min_xp,verification_mode FROM world_game_activities WHERE slug=$1 AND is_active=TRUE FOR SHARE",[activitySlug]);
      if(!activity.rowCount){await client.query("ROLLBACK");return res.status(404).json({ok:false,error:"مأموریت فعال پیدا نشد."});}
      const previousSkillActivity=previousCareerSkillActivity(activitySlug);
      if(previousSkillActivity){
        const prerequisite=await client.query(
          "SELECT 1 FROM world_game_activity_claims WHERE citizen_id=$1 AND activity_slug=$2 AND review_status='approved' LIMIT 1",
          [citizen.citizen_id,previousSkillActivity]);
        if(!prerequisite.rowCount){
          await client.query("ROLLBACK");
          return res.status(403).json({ok:false,error:"برای شروع این مهارت، مأموریت مهارت قبلی باید ابتدا توسط شاهپر تأیید شود."});
        }
      }
      const character=await client.query("SELECT level,total_xp FROM world_game_characters WHERE citizen_id=$1 FOR UPDATE",[citizen.citizen_id]);
      if(!character.rowCount||Number(character.rows[0].level)<Number(activity.rows[0].min_level)||Number(character.rows[0].total_xp)<Number(activity.rows[0].min_xp)){
        await client.query("ROLLBACK");return res.status(403).json({ok:false,error:"سطح یا XP کاراکتر برای این مأموریت کافی نیست."});
      }
      const existing=await client.query(
        "SELECT claim_id,review_status FROM world_game_activity_claims WHERE citizen_id=$1 AND activity_slug=$2 AND review_status IN ('pending','approved') LIMIT 1",
        [citizen.citizen_id,activitySlug]);
      if(existing.rowCount){await client.query("ROLLBACK");return res.status(409).json({ok:false,error:"این مأموریت قبلاً ثبت یا تأیید شده است."});}
      const revision=await client.query(
        "SELECT claim_id,attempt_no FROM world_game_activity_claims WHERE citizen_id=$1 AND activity_slug=$2 AND review_status='needs_revision' ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
        [citizen.citizen_id,activitySlug]);
      let claim;
      if(revision.rowCount){
        claim=await client.query(
          `UPDATE world_game_activity_claims SET evidence_text=$2,evidence_url=$3,review_status='pending',
             reviewer_note=NULL,reviewed_at=NULL
           WHERE claim_id=$1 RETURNING claim_id,activity_slug,attempt_no,review_status,created_at`,
          [revision.rows[0].claim_id,evidenceText,evidenceUrl]);
      }else{
        const attempt=await client.query("SELECT COALESCE(MAX(attempt_no),0)+1 AS next_attempt FROM world_game_activity_claims WHERE citizen_id=$1 AND activity_slug=$2",[citizen.citizen_id,activitySlug]);
        claim=await client.query(
          `INSERT INTO world_game_activity_claims(claim_id,citizen_id,activity_slug,attempt_no,evidence_text,evidence_url)
           VALUES($1,$2,$3,$4,$5,$6) RETURNING claim_id,activity_slug,attempt_no,review_status,created_at`,
          [randomUUID(),citizen.citizen_id,activitySlug,Number(attempt.rows[0].next_attempt),evidenceText,evidenceUrl]);
      }
      await client.query("UPDATE world_identity_challenges SET consumed_at=NOW() WHERE challenge_id=$1",[challengeId]);
      const audit=await appendIdentityAudit(client,"game.activity_claim_submitted",citizen.citizen_id,
        {claimId:claim.rows[0].claim_id,activitySlug,attemptNo:claim.rows[0].attempt_no});
      await client.query("COMMIT");
      try {
        await pool.query("UPDATE world_game_activity_claims SET review_attempts=review_attempts+1,review_next_attempt_at=NOW()+INTERVAL '5 minutes' WHERE claim_id=$1 AND review_status='pending'",[claim.rows[0].claim_id]);
        const activityRecord={displayName:activity.rows[0].display_name,description:activity.rows[0].description,
          instructions:activity.rows[0].instructions,baseXp:Number(activity.rows[0].base_xp)};
        const decision=await evaluateMissionEvidence({activity:activityRecord,evidenceText,evidenceUrl,env,fetchImpl});
        decision.model=env.SHAHPAR_GAME_REVIEW_MODEL||env.AI_MODEL||"gpt-4o-mini";
        const applied=await applyShahparMissionDecision({pool,claimId:claim.rows[0].claim_id,
          citizenId:citizen.citizen_id,activity:activityRecord,evidenceText,decision});
        if(!applied.applied) return res.status(409).json({ok:false,error:"وضعیت این مأموریت هم‌زمان تغییر کرده است."});
        return res.status(201).set("Cache-Control","no-store").json({ok:true,claim:applied.claim,
          character:applied.character,skillCredential:applied.skillCredential,governance:{engine:"shahpar-central-ai",policyVersion:SHAHPAR_GAME_POLICY_VERSION,
            confidence:decision.confidence,score:decision.score,reason:decision.reason,guidance:decision.guidance},
          audit,note:decision.status==="approved"?"شاهپر مأموریت را تأیید کرد و XP مجازی به‌صورت خودکار افزوده شد.":"شاهپر مأموریت را ارزیابی کرد؛ برای دریافت XP، مدرک را طبق راهنمای ارائه‌شده اصلاح کنید."});
      } catch(reviewError) {
        console.error("Shahpar game review unavailable:",reviewError.code||reviewError.message);
        await pool.query("UPDATE world_game_activity_claims SET review_error_code=$2,review_next_attempt_at=NOW()+INTERVAL '1 minute' WHERE claim_id=$1 AND review_status='pending'",[claim.rows[0].claim_id,String(reviewError.code||"SHAHPAR_REVIEW_FAILED").slice(0,80)]).catch(()=>{});
        return res.status(202).set("Cache-Control","no-store").json({ok:true,claim:claim.rows[0],
          governance:{engine:"shahpar-central-ai",status:"queued",retryRequired:true},
          note:"گزارش ثبت شد اما سرویس هوش مرکزی موقتاً پاسخ نداد؛ امتیازی صادر نشده است."});
      }
    }catch(error){
      if(client) await client.query("ROLLBACK").catch(()=>{});
      if(error.code==="23505") return res.status(409).json({ok:false,error:"این مأموریت هم‌اکنون ثبت یا تأیید شده است."});
      return publicError(res,error,"ثبت گزارش مأموریت ناموفق بود.");
    }finally{client?.release();}
  });


  router.post("/game/session", identityRateLimit, async (req,res) => {
    if (!ready()) return unavailable(res);
    const challengeId=String(req.body?.challengeId||"").toLowerCase();
    const proof=validChallengeInput(req.body?.challenge,req.body?.signature);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(challengeId)||!proof)
      return res.status(400).json({ok:false,error:"چالش یا امضای ورود آنلاین معتبر نیست."});
    let client;
    try{
      client=await pool.connect();await client.query("BEGIN");
      const match=await client.query("SELECT challenge.challenge_hash,citizen.citizen_id,citizen.key_fingerprint,citizen.account_status,citizen.created_at,citizen.public_id,citizen.public_alias,character.character_name,character.archetype,character.level FROM world_identity_challenges challenge JOIN world_citizens citizen ON citizen.key_fingerprint=challenge.key_fingerprint JOIN world_game_characters character ON character.citizen_id=citizen.citizen_id WHERE challenge.challenge_id=$1 AND challenge.purpose='game-session' AND challenge.consumed_at IS NULL AND challenge.expires_at>NOW() FOR UPDATE OF challenge,citizen",[challengeId]);
      if(!match.rowCount||match.rows[0].challenge_hash.trim()!==proof.challengeHash||match.rows[0].account_status!=="active"){
        await client.query("ROLLBACK");return res.status(401).json({ok:false,error:"چالش نشست آنلاین نامعتبر یا منقضی است."});
      }
      const citizen=match.rows[0];
      if (env.SURAYA_REQUIRE_VERIFIED_CONTACTS === "true") {
        const gate = await client.query(
          `SELECT EXISTS(SELECT 1 FROM world_citizen_contacts WHERE citizen_id=$1) AS has_verified_contact,
                  (SELECT applied_at FROM world_schema_migrations WHERE version='028_world_verified_contact_accounts') AS gate_since`,
          [citizen.citizen_id]);
        const gateSince = gate.rows[0]?.gate_since ? new Date(gate.rows[0].gate_since).getTime() : Number.POSITIVE_INFINITY;
        const createdAt = new Date(citizen.created_at).getTime();
        if (Number.isFinite(createdAt) && createdAt >= gateSince && !gate.rows[0]?.has_verified_contact) {
          await client.query("ROLLBACK");
          return res.status(403).json({ok:false,error:"برای ورود به جهان ابتدا ایمیل یا شماره موبایل خود را در بخش هویت دیجیتال تأیید کنید.",code:"VERIFIED_CONTACT_REQUIRED"});
        }
      }
      const keyRow=await client.query("SELECT public_key FROM world_citizens WHERE citizen_id=$1",[citizen.citizen_id]);
      const key=parseEd25519PublicKey(keyRow.rows[0]?.public_key);
      if(!key||key.fingerprint!==citizen.key_fingerprint.trim()||!verifySignature(null,identityProofMessage(proof.challengeBytes,"game-session",{}),key.key,proof.signatureBytes)){
        await client.query("ROLLBACK");return res.status(401).json({ok:false,error:"امضای نشست آنلاین معتبر نیست."});
      }
      const sessionToken=randomBytes(32).toString("base64url");
      const sessionHash=createHash("sha256").update(sessionToken).digest("hex");
      const session=await client.query("INSERT INTO world_game_sessions(session_id,citizen_id,session_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '24 hours') ON CONFLICT(citizen_id) DO UPDATE SET session_hash=EXCLUDED.session_hash,expires_at=EXCLUDED.expires_at,revoked_at=NULL,last_seen_at=NOW() RETURNING session_id,expires_at",[randomUUID(),citizen.citizen_id,sessionHash]);
      await client.query("DELETE FROM world_game_presence WHERE citizen_id=$1",[citizen.citizen_id]);
      await client.query("UPDATE world_identity_challenges SET consumed_at=NOW() WHERE challenge_id=$1",[challengeId]);
      await appendIdentityAudit(client,"game.online_session_started",citizen.citizen_id,{sessionId:session.rows[0].session_id});
      await client.query("COMMIT");
      return res.set("Cache-Control","no-store").json({ok:true,sessionToken,expiresAt:session.rows[0].expires_at,player:{public_id:citizen.public_id,public_alias:citizen.public_alias,character_name:citizen.character_name,archetype:citizen.archetype,level:citizen.level},note:"نشست آنلاین ۲۴ ساعته است؛ فقط هش توکن در پایگاه داده نگهداری می‌شود."});
    }catch(error){if(client)await client.query("ROLLBACK").catch(()=>{});return publicError(res,error,"ساخت نشست آنلاین ناموفق بود.");}
    finally{client?.release();}
  });

  router.delete("/game/session", async (req,res) => {
    if(!ready()) return unavailable(res);
    try{
      const session=await resolveGameSession(req);
      if(!session)return res.status(401).json({ok:false,error:"نشست آنلاین معتبر نیست."});
      await pool.query("UPDATE world_game_sessions SET revoked_at=NOW() WHERE session_id=$1",[session.session_id]);
      await pool.query("DELETE FROM world_game_presence WHERE citizen_id=$1",[session.citizen_id]);
      return res.json({ok:true,revoked:true});
    }catch(error){return publicError(res,error,"خروج از نشست آنلاین ناموفق بود.");}
  });

  router.post("/game/presence", async (req,res) => {
    if(!ready()) return unavailable(res);
    const x=Number(req.body?.x),z=Number(req.body?.z),heading=Number(req.body?.heading);
    const regionSlug=typeof req.body?.regionSlug==="string"?req.body.regionSlug.trim().toLowerCase():"tabriz";
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(heading)||x < -120||x > 120||z < -120||z > 120||heading < -6.284||heading > 6.284||!/^[a-z0-9-]{2,100}$/.test(regionSlug))
      return res.status(400).json({ok:false,error:"موقعیت کاراکتر یا منطقه معتبر نیست."});
    try{
      const session=await resolveGameSession(req);
      if(!session)return res.status(401).json({ok:false,error:"برای حضور آنلاین ابتدا وارد حساب شهروندی شوید."});
      await pool.query("INSERT INTO world_game_travel_state(citizen_id,current_region_slug) VALUES($1,'tabriz') ON CONFLICT(citizen_id) DO NOTHING",[session.citizen_id]);
      const current=await pool.query("SELECT current_region_slug FROM world_game_travel_state WHERE citizen_id=$1",[session.citizen_id]);
      if(current.rows[0]?.current_region_slug!==regionSlug)return res.status(409).json({ok:false,error:"منطقهٔ ارسالی با موقعیت ذخیره‌شدهٔ کاراکتر یکسان نیست."});
      await pool.query("INSERT INTO world_game_presence(citizen_id,session_id,region_slug,position_x,position_z,heading,last_seen_at) VALUES($1,$2,$3,$4,$5,$6,NOW()) ON CONFLICT(citizen_id) DO UPDATE SET session_id=EXCLUDED.session_id,region_slug=EXCLUDED.region_slug,position_x=EXCLUDED.position_x,position_z=EXCLUDED.position_z,heading=EXCLUDED.heading,last_seen_at=NOW()",[session.citizen_id,session.session_id,regionSlug,x,z,heading]);
      await pool.query("UPDATE world_game_travel_state SET local_x=$2,local_z=$3,heading=$4,updated_at=NOW() WHERE citizen_id=$1",[session.citizen_id,x,z,heading]);
      await pool.query("UPDATE world_game_sessions SET last_seen_at=NOW() WHERE session_id=$1",[session.session_id]);
      return res.set("Cache-Control","no-store").json({ok:true,updated:true});
    }catch(error){return publicError(res,error,"ثبت موقعیت بازی ممکن نشد.");}
  });

  router.get("/game/presence", async (req,res) => {
    if(!ready()) return unavailable(res);
    if(!allowGameRead(req,res))return;
    try{
      await pool.query("DELETE FROM world_game_presence WHERE last_seen_at<NOW()-INTERVAL '90 seconds'");
      const regionSlug=typeof req.query.region==="string"?req.query.region.trim().toLowerCase():"tabriz";
      if(!/^[a-z0-9-]{2,100}$/.test(regionSlug))return res.status(400).json({ok:false,error:"منطقهٔ حضور معتبر نیست."});
      const result=await pool.query("SELECT citizen.public_id,citizen.public_alias,character.character_name,character.archetype,character.level,presence.region_slug,presence.position_x,presence.position_z,presence.heading,presence.last_seen_at FROM world_game_presence presence JOIN world_game_sessions session ON session.session_id=presence.session_id JOIN world_citizens citizen ON citizen.citizen_id=presence.citizen_id JOIN world_game_characters character ON character.citizen_id=citizen.citizen_id WHERE presence.region_slug=$1 AND presence.last_seen_at>NOW()-INTERVAL '45 seconds' AND session.revoked_at IS NULL AND session.expires_at>NOW() AND citizen.account_status='active' ORDER BY presence.last_seen_at DESC LIMIT 40",[regionSlug]);
      return res.set("Cache-Control","no-store").json({ok:true,players:result.rows,count:result.rowCount,regionSlug,transport:"http-polling",presenceTtlSeconds:45});
    }catch(error){return publicError(res,error,"دریافت بازیکنان آنلاین ممکن نشد.");}
  });

  router.post("/game/chat", async (req,res) => {
    if(!ready()) return unavailable(res);
    const body=typeof req.body?.message==="string"?req.body.message.trim():"";
    if(!body||body.length>280)return res.status(400).json({ok:false,error:"پیام باید بین ۱ تا ۲۸۰ نویسه باشد."});
    try{
      const session=await resolveGameSession(req);
      if(!session)return res.status(401).json({ok:false,error:"برای گفت‌وگو ابتدا وارد شهر شوید."});
      const now=Date.now(),window=gameChatWindows.get(session.citizen_id)||{start:now,count:0};
      if(now-window.start>10000){window.start=now;window.count=0;}
      if(window.count>=5)return res.status(429).json({ok:false,error:"برای جلوگیری از هرزپیام، کمی آهسته‌تر پیام بدهید."});
      window.count++;gameChatWindows.set(session.citizen_id,window);
      if(gameChatWindows.size>5000)for(const [id,value] of gameChatWindows)if(now-value.start>60000)gameChatWindows.delete(id);
      const location=await pool.query("SELECT current_region_slug FROM world_game_travel_state WHERE citizen_id=$1",[session.citizen_id]);
      const regionSlug=location.rows[0]?.current_region_slug||"tabriz";
      const result=await pool.query("INSERT INTO world_game_chat(citizen_id,region_slug,body) VALUES($1,$2,$3) RETURNING message_id,region_slug,body,created_at",[session.citizen_id,regionSlug,body]);
      return res.status(201).json({ok:true,message:{...result.rows[0],public_alias:session.public_alias,character_name:session.character_name}});
    }catch(error){return publicError(res,error,"ارسال پیام شهر ناموفق بود.");}
  });

  router.get("/game/chat", async (req,res) => {
    if(!ready()) return unavailable(res);
    if(!allowGameRead(req,res))return;
    const sinceRaw=typeof req.query.since==="string"?req.query.since:"";
    const parsed=sinceRaw?Date.parse(sinceRaw):Date.now()-15*60*1000;
    const since=Number.isFinite(parsed)?new Date(parsed).toISOString():new Date(Date.now()-15*60*1000).toISOString();
    const regionSlug=typeof req.query.region==="string"?req.query.region.trim().toLowerCase():"tabriz";
    if(!/^[a-z0-9-]{2,100}$/.test(regionSlug))return res.status(400).json({ok:false,error:"منطقهٔ گفت‌وگو معتبر نیست."});
    try{
      const result=await pool.query("SELECT chat.message_id,chat.region_slug,chat.body,chat.created_at,citizen.public_alias,character.character_name FROM world_game_chat chat JOIN world_citizens citizen ON citizen.citizen_id=chat.citizen_id JOIN world_game_characters character ON character.citizen_id=chat.citizen_id WHERE chat.region_slug=$2 AND chat.created_at>$1::timestamptz ORDER BY chat.created_at ASC LIMIT 50",[since,regionSlug]);
      return res.set("Cache-Control","no-store").json({ok:true,messages:result.rows});
    }catch(error){return publicError(res,error,"دریافت گفت‌وگوی شهر ممکن نشد.");}
  });

  router.get("/metrics", async (_req, res) => {
    if (!ready()) return unavailable(res);
    try {
      const [regions, entities, events, systems, geography, sources, agents, scenarios] = await Promise.all([
        pool.query("SELECT COUNT(*)::int AS count FROM world_regions WHERE lifecycle_status='published'"),
        pool.query("SELECT entity_type, COUNT(*)::int AS count FROM world_entities WHERE lifecycle_status='published' GROUP BY entity_type ORDER BY entity_type"),
        pool.query("SELECT COUNT(*)::int AS count FROM world_events WHERE visibility='public'"),
        pool.query("SELECT maturity_status, data_status, COUNT(*)::int AS count FROM world_systems WHERE is_public=TRUE GROUP BY maturity_status, data_status ORDER BY maturity_status, data_status"),
        pool.query(`SELECT COUNT(*) FILTER (WHERE geometry IS NOT NULL)::int AS geojson_geometries,
          COUNT(*) FILTER (WHERE entity_type='district' AND geometry IS NOT NULL)::int AS district_geometries,
          COUNT(*) FILTER (WHERE entity_type='neighborhood' AND geometry IS NOT NULL)::int AS neighborhood_geometries,
          COUNT(*) FILTER (WHERE position ? 'lat' AND position ? 'lon')::int AS reference_points
          FROM world_entities WHERE lifecycle_status='published'`),
        pool.query("SELECT verification_status, license_status, COUNT(*)::int AS count, COUNT(*) FILTER (WHERE geometry_import_allowed=TRUE)::int AS geometry_import_allowed FROM world_data_sources WHERE is_public=TRUE GROUP BY verification_status, license_status ORDER BY verification_status, license_status"),
        pool.query("SELECT runtime_status, autonomy_level, enabled, COUNT(*)::int AS count FROM world_agent_profiles WHERE is_public=TRUE GROUP BY runtime_status, autonomy_level, enabled ORDER BY runtime_status, autonomy_level"),
        pool.query("SELECT simulation_status, external_effects_enabled, COUNT(*)::int AS count FROM world_scenarios WHERE is_public=TRUE GROUP BY simulation_status, external_effects_enabled ORDER BY simulation_status")
      ]);
      const entityCount = entities.rows.reduce((sum, row) => sum + row.count, 0);
      const systemCount = systems.rows.reduce((sum, row) => sum + row.count, 0);
      const sourceCount = sources.rows.reduce((sum, row) => sum + row.count, 0);
      const agentCount = agents.rows.reduce((sum, row) => sum + row.count, 0);
      const scenarioCount = scenarios.rows.reduce((sum, row) => sum + row.count, 0);
      const geo = geography.rows[0] || {};
      return res.set("Cache-Control", "no-store").json({
        ok: true, worldVersion: manifest.worldVersion, generatedAt: new Date().toISOString(),
        counts: { regions: regions.rows[0]?.count || 0, entities: entityCount,
          publicEvents: events.rows[0]?.count || 0, citySystems: systemCount, dataSources: sourceCount, agentBlueprints: agentCount, scenarioTemplates: scenarioCount },
        entityTypes: entities.rows, systemStates: systems.rows, sourceStates: sources.rows, agentStates: agents.rows, scenarioStates: scenarios.rows,
        geography: geo,
        quality: {
          geometryBoundariesAvailable: Number(geo.district_geometries || 0) > 0 || Number(geo.neighborhood_geometries || 0) > 0,
          liveCityDataAvailable: systems.rows.some(row => row.data_status === "live"),
          sourceRegistryAvailable: sourceCount > 0,
          unverifiedSourcesPresent: sources.rows.some(row => row.verification_status !== "verified" || row.license_status === "unknown" || row.license_status === "not-reviewed"),
          sourceApprovalRequired: true,
          agentRuntimeEnabled: agents.rows.some(row => row.enabled === true && row.runtime_status === "active"),
          agentExecutionEnabled: false,
          agentPrivateDataAccessEnabled: false,
          scenarioRunsEnabled: false,
          externalScenarioEffectsEnabled: false,
          autonomousOperationsEnabled: false
        },
        note: "شاخص‌ها از رکوردهای منتشرشده پایگاه داده محاسبه می‌شوند؛ نبود دادهٔ زنده یا مرز GIS صریحاً گزارش می‌شود."
      });
    } catch (error) { return publicError(res, error, "محاسبهٔ شاخص‌های جهان ممکن نشد."); }
  });

  router.get("/geography", async (_req, res) => {
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE geometry IS NOT NULL)::int AS geojson_geometries,
           COUNT(*) FILTER (WHERE entity_type='district' AND geometry IS NOT NULL)::int AS district_geometries,
           COUNT(*) FILTER (WHERE entity_type='neighborhood' AND geometry IS NOT NULL)::int AS neighborhood_geometries,
           COUNT(*) FILTER (WHERE position ? 'lat' AND position ? 'lon')::int AS reference_points
         FROM world_entities WHERE lifecycle_status='published'`
      );
      const counts = result.rows[0] || {};
      return res.set("Cache-Control", "public, max-age=60").json({
        ok: true, geometryFormat: "GeoJSON Geometry", counts,
        municipalBoundaryGeometry: Number(counts.district_geometries || 0) > 0,
        neighborhoodBoundaryGeometry: Number(counts.neighborhood_geometries || 0) > 0,
        note: "فقط هندسه‌های GeoJSON ثبت‌شده نمایش داده می‌شوند؛ هیچ مرزی از روی نام یا نقطه حدس زده نمی‌شود."
      });
    } catch (error) { return publicError(res, error, "گزارش وضعیت داده‌های جغرافیایی ممکن نشد."); }
  });

  router.get("/environment", async (req, res) => {
    if (!ready()) return unavailable(res);
    const region = typeof req.query.region === "string" ? req.query.region.trim().toLowerCase() : "";
    if (region && !/^[a-z0-9-]{1,100}$/.test(region)) return res.status(400).json({ ok: false, error: "شناسهٔ منطقه معتبر نیست." });
    try {
      const result = await pool.query(
        `SELECT layer.layer_id, layer.layer_type, layer.dataset_version, layer.data,
                layer.review_status, layer.created_at, region.slug AS region_slug, region.display_name AS region_name
         FROM world_environment_layers layer LEFT JOIN world_regions region ON region.region_id=layer.region_id
         WHERE layer.review_status='published' AND ($1::text='' OR region.slug=$1)
         ORDER BY layer.layer_type, layer.created_at DESC LIMIT 100`, [region]
      );
      return res.json({ ok: true, layers: result.rows, count: result.rowCount, liveMeasurements: false,
        note: "این نسخه فقط داده‌های منتشرشده را نشان می‌دهد؛ حسگر و هواشناسی زنده متصل نیست." });
    } catch (error) { return publicError(res, error, "دریافت لایه‌های محیطی ممکن نشد."); }
  });

  router.get("/clock", async (_req, res) => {
    if (!ready()) return unavailable(res);
    try {
      const result = await pool.query(
        `SELECT clock_id, paused, speed,
          CASE WHEN paused THEN world_anchor_at
               ELSE world_anchor_at + ((NOW() - real_anchor_at) * speed::double precision)
          END AS world_time, updated_at
         FROM world_simulation_state WHERE clock_id=1 LIMIT 1`
      );
      if (!result.rowCount) return res.status(503).json({ ok: false, error: "ساعت جهان پیکربندی نشده است." });
      return res.set("Cache-Control", "no-store").json({ ok: true, clock: { ...result.rows[0], ...describeWorldTime(result.rows[0].world_time) } });
    } catch (error) { return publicError(res, error, "خواندن ساعت جهان ممکن نشد."); }
  });

  router.get("/events", async (req, res) => {
    if (!ready()) return unavailable(res);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 50);
    try {
      const result = await pool.query(
        `SELECT event_id, event_type, schema_version, occurred_at, payload FROM world_events
         WHERE visibility='public' ORDER BY occurred_at DESC LIMIT $1`, [limit]
      );
      return res.json({ ok: true, events: result.rows });
    } catch (error) { return publicError(res, error, "دریافت رویدادهای جهان ممکن نشد."); }
  });

  router.get("/snapshot", async (_req, res) => {
    if (!ready()) return unavailable(res);
    try {
      const [regions, entities, events, clock, systems, sources, agents, scenarios] = await Promise.all([
        pool.query("SELECT COUNT(*)::int AS count FROM world_regions WHERE lifecycle_status='published'"),
        pool.query("SELECT entity_type, COUNT(*)::int AS count FROM world_entities WHERE lifecycle_status='published' GROUP BY entity_type ORDER BY entity_type"),
        pool.query("SELECT COUNT(*)::int AS count FROM world_events WHERE visibility='public'"),
        pool.query(`SELECT CASE WHEN paused THEN world_anchor_at ELSE world_anchor_at + ((NOW()-real_anchor_at)*speed::double precision) END AS world_time, speed, paused FROM world_simulation_state WHERE clock_id=1`),
        pool.query("SELECT COUNT(*)::int AS count FROM world_systems WHERE is_public=TRUE"),
        pool.query("SELECT COUNT(*)::int AS count FROM world_data_sources WHERE is_public=TRUE"),
        pool.query("SELECT COUNT(*)::int AS count FROM world_agent_profiles WHERE is_public=TRUE"),
        pool.query("SELECT COUNT(*)::int AS count FROM world_scenarios WHERE is_public=TRUE")
      ]);
      return res.set("Cache-Control", "no-store").json({
        ok: true, worldVersion: "0.16.0",
        counts: { regions: regions.rows[0]?.count || 0, entities: entities.rows.reduce((sum, row) => sum + row.count, 0), publicEvents: events.rows[0]?.count || 0, citySystems: systems.rows[0]?.count || 0, dataSources: sources.rows[0]?.count || 0, agentBlueprints: agents.rows[0]?.count || 0, scenarioTemplates: scenarios.rows[0]?.count || 0 },
        entityTypes: entities.rows, clock: clock.rows[0] ? { ...clock.rows[0], ...describeWorldTime(clock.rows[0].world_time) } : null,
        layers: manifest.simulationLayers, activation: manifest.activation
      });
    } catch (error) { return publicError(res, error, "ساخت تصویر کلی جهان ممکن نشد."); }
  });

  return router;
}
