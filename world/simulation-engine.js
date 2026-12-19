const definitions = {
  "urban-mobility-flow": {
    domain: "transport", label: "جریان جابه‌جایی شهری",
    fields: {
      tripsPerHour: { min: 0, max: 100000, default: 12000 },
      roadCapacityPerHour: { min: 1, max: 150000, default: 10000 },
      transitCapacityPerHour: { min: 0, max: 100000, default: 3000 }
    },
    calculate: ({ tripsPerHour, roadCapacityPerHour, transitCapacityPerHour }) => {
      const capacity = roadCapacityPerHour + transitCapacityPerHour;
      const utilization = capacity ? tripsPerHour / capacity : 0;
      return {
        indicators: [
          { key: "capacityPerHour", label: "ظرفیت فرضی ساعتی", value: capacity, unit: "سفر/ساعت" },
          { key: "utilizationPercent", label: "نسبت تقاضا به ظرفیت", value: round(utilization * 100), unit: "%" },
          { key: "unservedTripsPerHour", label: "تقاضای پوشش‌نیافته", value: Math.max(0, Math.round(tripsPerHour - capacity)), unit: "سفر/ساعت" }
        ],
        assessment: utilization > 1 ? "over-capacity" : utilization > 0.85 ? "high-pressure" : "within-assumed-capacity",
        assumptions: ["ظرفیت جاده و حمل‌ونقل عمومی به‌صورت جمع ساده مدل شده‌اند.", "توزیع مکانی، زمان سفر، شبکه معابر و رفتار مسافران مدل نشده است."]
      };
    }
  },
  "urban-heat-island": {
    domain: "environment", label: "جزیرهٔ حرارتی شهری",
    fields: {
      ambientTempC: { min: -20, max: 60, default: 32 },
      builtDensityPercent: { min: 0, max: 100, default: 65 },
      greenCoveragePercent: { min: 0, max: 100, default: 20 },
      shadeCoveragePercent: { min: 0, max: 100, default: 25 }
    },
    calculate: ({ ambientTempC, builtDensityPercent, greenCoveragePercent, shadeCoveragePercent }) => {
      const index = ambientTempC + builtDensityPercent * 0.08 - greenCoveragePercent * 0.04 - shadeCoveragePercent * 0.03;
      return {
        indicators: [
          { key: "illustrativeHeatIndexC", label: "شاخص گرمای شهریِ نمایشی", value: round(index, 1), unit: "°C معادل" },
          { key: "greenCoveragePercent", label: "پوشش سبز ورودی", value: greenCoveragePercent, unit: "%" },
          { key: "shadeCoveragePercent", label: "پوشش سایه ورودی", value: shadeCoveragePercent, unit: "%" }
        ],
        assessment: index >= 38 ? "elevated-illustrative-heat" : index >= 30 ? "moderate-illustrative-heat" : "lower-illustrative-heat",
        assumptions: ["ضرایب صرفاً نمایشی و فاقد کالیبراسیون اقلیمی تبریز هستند.", "این خروجی دمای واقعی یا پیش‌بینی هواشناسی نیست."]
      };
    }
  },
  "water-demand-stress": {
    domain: "water", label: "تنش تقاضای آب",
    fields: {
      demandM3PerDay: { min: 0, max: 1000000000, default: 100000 },
      availableSupplyM3PerDay: { min: 0, max: 1000000000, default: 95000 },
      reserveDays: { min: 0, max: 365, default: 20 }
    },
    calculate: ({ demandM3PerDay, availableSupplyM3PerDay, reserveDays }) => {
      const coverage = demandM3PerDay === 0 ? 1 : availableSupplyM3PerDay / demandM3PerDay;
      return {
        indicators: [
          { key: "coveragePercent", label: "پوشش تقاضای فرضی", value: round(coverage * 100), unit: "%" },
          { key: "dailyGapM3", label: "کسری روزانه", value: Math.max(0, Math.round(demandM3PerDay - availableSupplyM3PerDay)), unit: "مترمکعب/روز" },
          { key: "reserveDays", label: "ذخیرهٔ اعلام‌شده", value: reserveDays, unit: "روز" }
        ],
        assessment: coverage < 0.8 ? "high-stress" : coverage < 1 ? "supply-gap" : "balanced-assumption",
        assumptions: ["ذخیره به‌عنوان ورودی مستقل گزارش می‌شود و به منبع واقعی متصل نیست.", "کیفیت آب، تلفات شبکه، توزیع مکانی و حقابه مدل نشده است."]
      };
    }
  },
  "energy-demand-balance": {
    domain: "energy", label: "توازن تقاضای انرژی",
    fields: {
      demandMW: { min: 0, max: 100000, default: 1200 },
      availableSupplyMW: { min: 0, max: 100000, default: 1300 },
      renewableSharePercent: { min: 0, max: 100, default: 15 }
    },
    calculate: ({ demandMW, availableSupplyMW, renewableSharePercent }) => {
      const margin = demandMW === 0 ? 100 : ((availableSupplyMW - demandMW) / demandMW) * 100;
      return {
        indicators: [
          { key: "reserveMarginPercent", label: "حاشیهٔ ذخیرهٔ فرضی", value: round(margin), unit: "%" },
          { key: "supplyGapMW", label: "کسری توان", value: round(Math.max(0, demandMW - availableSupplyMW)), unit: "MW" },
          { key: "renewableSupplyMW", label: "توان تجدیدپذیرِ فرضی", value: round(availableSupplyMW * renewableSharePercent / 100), unit: "MW" }
        ],
        assessment: margin < 0 ? "assumed-shortfall" : margin < 10 ? "low-reserve" : "assumed-reserve-available",
        assumptions: ["تولید، مصرف و سهم تجدیدپذیر صرفاً ورودی فرضی هستند.", "هیچ شبکهٔ برق یا تجهیز واقعی کنترل یا پایش نمی‌شود."]
      };
    }
  },
  "emergency-readiness": {
    domain: "safety", label: "آمادگی مدیریت بحران",
    fields: {
      serviceReadinessPercent: { min: 0, max: 100, default: 70 },
      responseCoveragePercent: { min: 0, max: 100, default: 65 },
      drillsPerYear: { min: 0, max: 52, default: 2 }
    },
    calculate: ({ serviceReadinessPercent, responseCoveragePercent, drillsPerYear }) => {
      const exerciseFactor = Math.min(100, drillsPerYear * 10);
      const index = serviceReadinessPercent * 0.5 + responseCoveragePercent * 0.35 + exerciseFactor * 0.15;
      return {
        indicators: [
          { key: "tabletopReadinessIndex", label: "شاخص آمادگی تمرینی", value: round(index), unit: "/100" },
          { key: "serviceReadinessPercent", label: "آمادگی خدمات ورودی", value: serviceReadinessPercent, unit: "%" },
          { key: "responseCoveragePercent", label: "پوشش پاسخ ورودی", value: responseCoveragePercent, unit: "%" }
        ],
        assessment: index >= 80 ? "exercise-strong" : index >= 55 ? "exercise-moderate" : "exercise-needs-review",
        assumptions: ["این فقط تمرین رومیزی است و معیار رسمی آمادگی بحران نیست.", "هیچ هشدار عمومی، اعزام نیرو یا فرمان عملیاتی صادر نمی‌شود."]
      };
    }
  },
  "heritage-visitor-flow": {
    domain: "culture", label: "جریان بازدید میراث فرهنگی",
    fields: {
      visitorsPerHour: { min: 0, max: 100000, default: 500 },
      assumedSafeCapacityPerHour: { min: 1, max: 100000, default: 600 },
      accessibleRouteCount: { min: 0, max: 100, default: 2 }
    },
    calculate: ({ visitorsPerHour, assumedSafeCapacityPerHour, accessibleRouteCount }) => {
      const utilization = visitorsPerHour / assumedSafeCapacityPerHour;
      return {
        indicators: [
          { key: "capacityUtilizationPercent", label: "استفاده از ظرفیت فرضی", value: round(utilization * 100), unit: "%" },
          { key: "overCapacityVisitors", label: "تعداد بالاتر از ظرفیت فرضی", value: Math.max(0, Math.round(visitorsPerHour - assumedSafeCapacityPerHour)), unit: "نفر/ساعت" },
          { key: "accessibleRouteCount", label: "مسیرهای دسترس‌پذیر ورودی", value: accessibleRouteCount, unit: "مسیر" }
        ],
        assessment: utilization > 1 ? "over-assumed-capacity" : utilization > 0.8 ? "near-assumed-capacity" : "within-assumed-capacity",
        assumptions: ["ظرفیت ایمن باید توسط متولی میراث تعیین شود؛ مقدار پیش‌فرض صرفاً آزمایشی است.", "هیچ ردیابی فردی یا شمارشگر بازدیدکننده متصل نیست."]
      };
    }
  }
};

function round(value, digits = 2) {
  const scale = 10 ** digits;
  return Math.round((value + Number.EPSILON) * scale) / scale;
}

const inputLabels = {
  tripsPerHour: "تقاضای سفر در ساعت",
  roadCapacityPerHour: "ظرفیت جاده در ساعت",
  transitCapacityPerHour: "ظرفیت حمل‌ونقل عمومی در ساعت",
  ambientTempC: "دمای محیط فرضی",
  builtDensityPercent: "تراکم ساخت‌وساز",
  greenCoveragePercent: "پوشش سبز",
  shadeCoveragePercent: "پوشش سایه",
  demandM3PerDay: "تقاضای آب روزانه",
  availableSupplyM3PerDay: "عرضهٔ آب روزانه",
  reserveDays: "روزهای ذخیره",
  demandMW: "تقاضای انرژی",
  availableSupplyMW: "عرضهٔ انرژی",
  renewableSharePercent: "سهم انرژی تجدیدپذیر",
  serviceReadinessPercent: "آمادگی خدمات",
  responseCoveragePercent: "پوشش پاسخ",
  drillsPerYear: "تعداد تمرین سالانه",
  visitorsPerHour: "بازدیدکننده در ساعت",
  assumedSafeCapacityPerHour: "ظرفیت ایمن فرضی در ساعت",
  accessibleRouteCount: "تعداد مسیرهای دسترس‌پذیر"
};

export function listSimulationModels() {
  return Object.entries(definitions).map(([slug, model]) => ({
    slug, domain: model.domain, label: model.label,
    inputs: Object.entries(model.fields).map(([key, field]) => ({ key, label: inputLabels[key] || key, ...field }))
  }));
}

export function previewScenario(slug, input = {}) {
  const model = definitions[slug];
  if (!model) {
    const error = new Error("سناریوی شبیه‌سازی پشتیبانی نمی‌شود.");
    error.status = 404;
    throw error;
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    const error = new Error("ورودی شبیه‌سازی باید یک شیء باشد.");
    error.status = 400;
    throw error;
  }
  const keys = Object.keys(input);
  const unknown = keys.filter(key => !Object.hasOwn(model.fields, key));
  if (unknown.length) {
    const error = new Error("پارامتر ناشناخته: " + unknown.join(", "));
    error.status = 400;
    throw error;
  }
  const values = {};
  for (const [key, field] of Object.entries(model.fields)) {
    const value = input[key] === undefined ? field.default : input[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < field.min || value > field.max) {
      const error = new Error("مقدار پارامتر " + key + " باید عددی بین " + field.min + " و " + field.max + " باشد.");
      error.status = 400;
      throw error;
    }
    values[key] = value;
  }
  const result = model.calculate(values);
  return {
    scenario: { slug, domain: model.domain, label: model.label },
    model: "suraya-deterministic-preview-v1",
    mode: "hypothetical-preview",
    inputs: values,
    ...result,
    safety: {
      liveDataConnected: false, calibratedForTabriz: false,
      externalEffectsEnabled: false, operationalRecommendation: false,
      requiresHumanReviewBeforeRealWorldUse: true
    },
    generatedAt: new Date().toISOString()
  };
}
