const categoryBase = {
  mapping: 15, heritage: 18, environment: 18, accessibility: 20,
  translation: 10, research: 18, "community-care": 18,
  software: 20, education: 14, other: 5
};

export const REPUTATION_POLICY_VERSION = "suraya-reputation-v1";

export function suggestReputationPoints({
  type, hasHttpsEvidence = false, hasRegisteredSource = false,
  impactScore, qualityScore
}) {
  if (!Object.hasOwn(categoryBase, type)) {
    const error = new Error("حوزهٔ مشارکت برای امتیازدهی معتبر نیست.");
    error.status = 400;
    throw error;
  }
  for (const [name, value] of [["impactScore", impactScore], ["qualityScore", qualityScore]]) {
    if (!Number.isInteger(value) || value < 1 || value > 5) {
      const error = new Error("امتیاز اثرگذاری و کیفیت باید عدد صحیح بین ۱ تا ۵ باشد.");
      error.status = 400;
      throw error;
    }
  }
  const base = categoryBase[type];
  const impact = (impactScore - 1) * 5;
  const quality = (qualityScore - 1) * 5;
  const evidence = (hasHttpsEvidence ? 5 : 0) + (hasRegisteredSource ? 5 : 0);
  const suggestedPoints = Math.min(60, base + impact + quality + evidence);
  return {
    policyVersion: REPUTATION_POLICY_VERSION,
    suggestedPoints,
    maximumPointsPerContribution: 100,
    breakdown: { categoryBase: base, impact, quality, httpsEvidence: hasHttpsEvidence ? 5 : 0, registeredSource: hasRegisteredSource ? 5 : 0 },
    reviewRequired: true,
    financialValue: false,
    transferable: false,
    note: "این عدد فقط پیشنهاد کمکی است؛ بازبین باید کیفیت مدرک، اصالت، تکراری‌نبودن و اثر واقعی را مستقلاً بررسی کند. امتیاز پول یا دارایی نیست."
  };
}

export function reputationPolicySummary() {
  return {
    version: REPUTATION_POLICY_VERSION,
    categoryBase,
    scoring: {
      impactScale: "1-5",
      qualityScale: "1-5",
      evidenceBonus: { httpsEvidence: 5, registeredSource: 5 },
      suggestedMaximum: 60,
      hardMaximum: 100,
      humanReviewRequired: true,
      overrideRequiresReason: true
    },
    financialValue: false,
    transferable: false
  };
}
