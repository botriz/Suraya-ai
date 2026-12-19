import express from "express";
import { describeWorldTime } from "./world-simulation.js";

const manifest = {
  world: "Suraya", apiVersion: "v1", worldVersion: "0.12.0", stage: "expansion",
  locale: { default: "azb-Arab", available: ["azb-Arab", "fa-IR", "en"] },
  officialLanguage: { name: "Azerbaijani Turkic", dialect: "Tabrizi", script: "Persian" },
  firstPlannedCity: { name: "Tabriz", status: "foundation" },
  simulationLayers: ["nature", "time", "geography", "environment", "cities", "heritage", "water", "municipal-districts", "neighborhoods", "entity-hierarchy", "city-systems", "mobility", "public-services", "culture", "economy", "intelligent-entities", "agent-permissions", "simulation-scenarios", "citizens", "participation", "reputation"],
  activation: {
    publicReadApi: true, worldExplorer: true, publicRegions: true, publicEntities: true,
    municipalDistricts: true, neighborhoods: true, entityHierarchy: true, entityDetails: true, citySystemsCatalog: true, worldMetrics: true, sourceRegistry: true, dataProvenance: true, unverifiedSourcesNotApproved: true, agentCatalog: true, agentRuntime: false, agentExecution: false, agentWriteAccess: false, agentPrivateDataAccess: false, scenarioCatalog: true, scenarioRuns: false, externalScenarioEffects: false, systemOperations: false, liveCityData: false, neighborhoodCoverage: "districts-01-to-10-curated", geographicReferencePoints: true, geoJsonEntityGeometry: true, municipalBoundaryGeometry: false, simulationClock: true, environmentCatalog: true, visitorAccounts: false,
    citizenRegistry: true, citizenPseudonymousProfiles: true, citizenSelfRegistration: false,
    participationPublicFeed: true, contributionModeration: true, reputationPoints: true,
    financialValue: false, virtualLedger: false, realPayments: false,
    characters: false, autonomousActions: false
  }
};

const publicError = (res, error, message) => {
  console.error("World API query failed:", error.message);
  return res.status(503).json({ ok: false, error: message });
};

export function createWorldRouter({ pool, isDatabaseReady }) {
  const router = express.Router();
  const ready = () => Boolean(pool && isDatabaseReady());
  const unavailable = (res) => res.status(503).json({ ok: false, error: "پایگاه دادهٔ جهان هنوز آماده نیست." });

  router.get("/status", (_req, res) => {
    res.set("Cache-Control", "no-store").status(200).json({
      ok: true, world: "Suraya", apiVersion: "v1", worldVersion: "0.12.0",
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
         ORDER BY CASE child.region_type WHEN 'country' THEN 1 WHEN 'province' THEN 2 WHEN 'city' THEN 3 ELSE 4 END, child.display_name`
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
        externalEffectsEnabled: false,
        note: "این موارد قالب سناریو هستند؛ اجرای سناریو، اتصال دادهٔ زنده و اثرگذاری بر جهان واقعی فعال نیست."
      });
    } catch (error) { return publicError(res, error, "دریافت قالب‌های شبیه‌سازی ممکن نشد."); }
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
        ok: true, worldVersion: "0.12.0", generatedAt: new Date().toISOString(),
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
        ok: true, worldVersion: "0.12.0",
        counts: { regions: regions.rows[0]?.count || 0, entities: entities.rows.reduce((sum, row) => sum + row.count, 0), publicEvents: events.rows[0]?.count || 0, citySystems: systems.rows[0]?.count || 0, dataSources: sources.rows[0]?.count || 0, agentBlueprints: agents.rows[0]?.count || 0, scenarioTemplates: scenarios.rows[0]?.count || 0 },
        entityTypes: entities.rows, clock: clock.rows[0] ? { ...clock.rows[0], ...describeWorldTime(clock.rows[0].world_time) } : null,
        layers: manifest.simulationLayers, activation: manifest.activation
      });
    } catch (error) { return publicError(res, error, "ساخت تصویر کلی جهان ممکن نشد."); }
  });

  return router;
}
