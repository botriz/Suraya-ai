export const GAME_PROGRESSION_VERSION = "suraya-game-progression-v1";
export const LEVEL_THRESHOLDS = Object.freeze([0,100,250,450,700,1000,1400,1900,2500,3200,4000,4900,5900,7000,8200,9500,10900,12400,14000,15700]);

export function levelForXp(totalXp) {
  if (!Number.isInteger(totalXp) || totalXp < 0) throw new TypeError("totalXp must be a non-negative integer");
  let level = 1;
  for (let i=1;i<LEVEL_THRESHOLDS.length;i++) if (totalXp >= LEVEL_THRESHOLDS[i]) level=i+1; else break;
  if (totalXp >= LEVEL_THRESHOLDS.at(-1)) level += Math.floor((totalXp-LEVEL_THRESHOLDS.at(-1))/1800);
  return Math.min(level,100);
}
export function perksForLevel(level) {
  if (!Number.isInteger(level) || level < 1 || level > 100) throw new TypeError("level must be an integer from 1 to 100");
  const perks = [{slug:"city-entry",title:"ورود به شهر",description:"دسترسی به فضای عمومی جهان و کاوشگر شهر."}];
  if(level>=2) perks.push({slug:"local-guide-badge",title:"نشان راهنمای محلی",description:"نشان افتخاری در پروفایل بازی؛ بدون امتیاز یا اختیار واقعی شهری."});
  if(level>=3) perks.push({slug:"workshop-access",title:"کارگاه‌های شهروندی",description:"دسترسی به فضاهای آموزشی و کارگاه‌های مجازی آینده."});
  if(level>=5) perks.push({slug:"community-host",title:"میزبان جامعه",description:"امکان پیشنهاد و میزبانی رویدادهای مجازی پس از تأیید."});
  if(level>=7) perks.push({slug:"mentor-path",title:"مسیر راهنمایی",description:"امکان راهنمایی تازه‌واردان در محیط مجازی؛ بدون دسترسی به داده خصوصی."});
  if(level>=10) perks.push({slug:"district-steward",title:"امین افتخاری ناحیه",description:"نشان افتخاری برای مشارکت مستمر؛ فاقد اختیار قانونی یا خدمات شهری واقعی."});
  return perks;
}
export function progressionFor(totalXp) {
  const level=levelForXp(totalXp);
  const currentThreshold=LEVEL_THRESHOLDS[Math.min(level-1,LEVEL_THRESHOLDS.length-1)] + (level>LEVEL_THRESHOLDS.length? (level-LEVEL_THRESHOLDS.length)*1800:0);
  const nextThreshold=level<LEVEL_THRESHOLDS.length?LEVEL_THRESHOLDS[level]:level*1800+LEVEL_THRESHOLDS.at(-1)-(LEVEL_THRESHOLDS.length*1800);
  return {version:GAME_PROGRESSION_VERSION,totalXp,level,currentLevelXp:Math.max(0,totalXp-currentThreshold),nextLevelXp:Math.max(0,nextThreshold-totalXp),nextLevelAt:nextThreshold,perks:perksForLevel(level)};
}
