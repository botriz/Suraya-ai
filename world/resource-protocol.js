import { createHash } from "node:crypto";

export const RESOURCE_PROTOCOL_VERSION = "suraya-proof-of-useful-work-v1";

const materials = {
  copper: {
    name: "مس",
    family: "elemental-metal",
    realWorldAnchor: { symbol: "Cu", atomicNumber: 29, referencePurityPercent: 99.9 },
    properties: ["electrical-conductivity", "thermal-conductivity", "corrosion-resistance"],
    uses: ["electrical-wire", "motor-winding", "electronics", "alloy-production"],
    production: { method: "ore-extraction-then-beneficiation-and-refining", gradeMetric: "copper-content-percent", qualityRange: [0, 100] }
  },
  iron: {
    name: "آهن",
    family: "elemental-metal",
    realWorldAnchor: { symbol: "Fe", atomicNumber: 26 },
    properties: ["strength-after-alloying", "magnetic-response", "oxidation-susceptibility"],
    uses: ["steelmaking", "construction", "machinery", "transport"],
    production: { method: "ore-extraction-beneficiation-and-smelting", gradeMetric: "iron-content-percent", qualityRange: [0, 100] }
  },
  bronze: {
    name: "برنز",
    family: "alloy",
    realWorldAnchor: { base: "copper", alloyingElement: "tin", typicalTinPercentRange: [5, 20] },
    properties: ["wear-resistance", "castability", "corrosion-resistance"],
    uses: ["bearings", "bushings", "marine-fittings", "art-casting"],
    production: { method: "verified-copper-and-tin-inputs-then-controlled-alloying", gradeMetric: "alloy-composition-conformance", qualityRange: [0, 100] }
  },
  silver: {
    name: "نقره",
    family: "elemental-metal",
    realWorldAnchor: { symbol: "Ag", atomicNumber: 47, referencePurityPercent: 99.9 },
    properties: ["very-high-electrical-conductivity", "reflectivity", "corrosion-behavior"],
    uses: ["electrical-contacts", "electronics", "solar-technology", "specialty-alloys"],
    production: { method: "ore-processing-and-refining", gradeMetric: "silver-purity-percent", qualityRange: [0, 100] }
  },
  gold: {
    name: "طلا",
    family: "elemental-metal",
    realWorldAnchor: { symbol: "Au", atomicNumber: 79, referencePurityPercent: 99.9 },
    properties: ["corrosion-resistance", "electrical-contact-reliability", "malleability"],
    uses: ["precision-electrical-contacts", "electronics", "specialty-coatings", "jewelry"],
    production: { method: "ore-processing-and-refining-with-assayed-output", gradeMetric: "gold-purity-percent", qualityRange: [0, 100] }
  },
  diamond: {
    name: "الماس",
    family: "crystalline-carbon",
    realWorldAnchor: { composition: "carbon", crystalStructure: "cubic-diamond" },
    properties: ["hardness", "thermal-conductivity", "optical-properties"],
    uses: ["cutting-tools", "abrasives", "heat-spreaders", "optics"],
    production: { method: "verified-natural-discovery-or-controlled-synthetic-growth", gradeMetric: "certified-crystal-quality", qualityRange: [0, 100] }
  },
  ruby: {
    name: "یاقوت",
    family: "corundum-gemstone",
    realWorldAnchor: { composition: "aluminium-oxide", chromium: "colour-causing-trace-element" },
    properties: ["hardness", "optical-transmission", "thermal-stability"],
    uses: ["precision-optics", "specialty-bearings", "laser-components", "jewelry"],
    production: { method: "verified-discovery-or-controlled-crystal-growth", gradeMetric: "certified-gem-quality", qualityRange: [0, 100] }
  }
};

const workTypes = {
  survey: { baseUnits: 1, evidenceRequired: true, reviewRequired: true },
  extraction: { baseUnits: 2, evidenceRequired: true, reviewRequired: true },
  refining: { baseUnits: 3, evidenceRequired: true, reviewRequired: true },
  manufacturing: { baseUnits: 4, evidenceRequired: true, reviewRequired: true },
  research: { baseUnits: 2, evidenceRequired: true, reviewRequired: true }
};

function fail(message) {
  const error = new Error(message);
  error.status = 400;
  throw error;
}

export function canonicalize(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) fail("عدد غیرمعتبر در دادهٔ رمزنگاری‌شده.");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return "[" + value.map(canonicalize).join(",") + "]";
  if (typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) {
    fail("فقط دادهٔ JSON ساده قابل امضای رمزنگاری است.");
  }
  return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonicalize(value[key])).join(",") + "}";
}

export function hashCanonical(value) {
  return createHash("sha256").update(canonicalize(value), "utf8").digest("hex");
}

export function listMaterialDefinitions() {
  return Object.entries(materials).map(([code, definition]) => ({
    code, ...definition,
    algorithmVersion: RESOURCE_PROTOCOL_VERSION,
    specificationHash: hashCanonical({ code, ...definition, algorithmVersion: RESOURCE_PROTOCOL_VERSION }),
    financialValue: false,
    transferable: false
  }));
}

export function getMaterialDefinition(code) {
  return listMaterialDefinitions().find(item => item.code === code) || null;
}

export function listUsefulWorkTypes() {
  return Object.entries(workTypes).map(([type, rules]) => ({ type, ...rules }));
}

export function calculateUsefulWork({ type, quantity, qualityScore, evidenceHash, sourceVerified = false }) {
  const rule = workTypes[type];
  if (!rule) fail("نوع فعالیت مفید شناخته‌شده نیست.");
  if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000) fail("مقدار فعالیت خارج از محدوده است.");
  if (!Number.isInteger(qualityScore) || qualityScore < 1 || qualityScore > 5) fail("امتیاز کیفیت باید عدد صحیح بین ۱ تا ۵ باشد.");
  if (typeof evidenceHash !== "string" || !/^[a-f0-9]{64}$/.test(evidenceHash)) fail("برای فعالیت، هش مدرک معتبر لازم است.");
  const qualityFactor = 0.5 + qualityScore * 0.1;
  const verificationFactor = sourceVerified ? 1 : 0.5;
  const proposedUnits = Math.min(10000, Math.floor(quantity * rule.baseUnits * qualityFactor * verificationFactor * 100) / 100);
  return {
    protocolVersion: RESOURCE_PROTOCOL_VERSION,
    workType: type,
    proposedUnits,
    qualityFactor,
    verificationFactor,
    evidenceHash,
    requiresHumanReview: true,
    issuanceStatus: "pending-review",
    financialValue: false,
    transferable: false,
    note: "این خروجی فقط پیشنهاد واحد مشارکت مجازی است؛ تا تأیید مستقل انسانی هیچ موجودی صادر نمی‌شود و ارزش پولی ندارد."
  };
}

export function createWorkReceipt({ receiptId, actorRef, work, previousHash, createdAt }) {
  if (typeof receiptId !== "string" || !/^[a-zA-Z0-9_-]{8,100}$/.test(receiptId)) fail("شناسهٔ رسید معتبر نیست.");
  if (typeof actorRef !== "string" || !/^[a-zA-Z0-9_-]{3,100}$/.test(actorRef)) fail("شناسهٔ ناشناس مشارکت‌کننده معتبر نیست.");
  if (typeof previousHash !== "string" || !/^[a-f0-9]{64}$/.test(previousHash)) fail("هش قبلی زنجیره معتبر نیست.");
  if (!work || work.protocolVersion !== RESOURCE_PROTOCOL_VERSION || work.requiresHumanReview !== true) fail("پیشنهاد فعالیت با پروتکل جاری سازگار نیست.");
  const payload = { protocolVersion: RESOURCE_PROTOCOL_VERSION, receiptId, actorRef, work, previousHash, createdAt: new Date(createdAt).toISOString() };
  return { ...payload, receiptHash: hashCanonical(payload) };
}

export function verifyWorkReceipt(receipt) {
  if (!receipt || typeof receipt !== "object" || !/^[a-f0-9]{64}$/.test(receipt.receiptHash || "")) return false;
  const { receiptHash, ...payload } = receipt;
  try { return hashCanonical(payload) === receiptHash; } catch { return false; }
}

export function resourceProtocolSummary() {
  return {
    version: RESOURCE_PROTOCOL_VERSION,
    consensus: "proof-of-useful-work-with-human-verification",
    cryptography: ["SHA-256 canonical specification fingerprints", "hash-chained work receipts", "idempotent receipt identifiers"],
    workTypes: listUsefulWorkTypes(),
    issuance: { automatic: false, humanReviewRequired: true, dailyCapsRequired: true, sourceAndEvidenceRequired: true },
    mining: { energyWastePuzzle: false, usefulActivityRequired: true, duplicateWorkRejected: true },
    realWorldValue: false,
    transferable: false,
    disclaimer: "Protocol foundation only. It does not create real commodities, financial assets, or redeemable currency."
  };
}
