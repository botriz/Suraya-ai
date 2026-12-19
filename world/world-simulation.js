const phaseDefinitions = [
  { id: "dawn", start: 5, end: 7, label: "سپیده‌دم", light: 0.34 },
  { id: "day", start: 7, end: 17, label: "روز", light: 1 },
  { id: "dusk", start: 17, end: 19, label: "غروب", light: 0.42 },
  { id: "night", start: 19, end: 29, label: "شب", light: 0.12 },
  { id: "night", start: 0, end: 5, label: "شب", light: 0.12 }
];

const seasons = {
  spring: { label: "بهار", months: [3, 4, 5] },
  summer: { label: "تابستان", months: [6, 7, 8] },
  autumn: { label: "پاییز", months: [9, 10, 11] },
  winter: { label: "زمستان", months: [12, 1, 2] }
};

export function describeWorldTime(value, timeZone = "Asia/Tehran") {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError("World time must be a valid date.");

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    hourCycle: "h23"
  }).formatToParts(date);
  const fields = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const hour = Number(fields.hour);
  const month = Number(fields.month);
  const season = Object.entries(seasons).find(([, item]) => item.months.includes(month));
  const phase = phaseDefinitions.find(item => hour >= item.start && hour < item.end);

  return {
    timeZone,
    localHour: hour,
    localMonth: month,
    skyPhase: phase.id,
    skyPhaseLabel: phase.label,
    lightLevel: phase.light,
    season: season[0],
    seasonLabel: season[1].label,
    hemisphere: "north",
    model: "simple-civil-cycle-v1",
    liveWeather: false
  };
}
