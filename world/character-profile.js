const allowedFaceModifierKeys = ["eyes/eye-scale","nose/nose-scale-horiz","chin/chin-width","chin/chin-prominent","cheek/cheek-bones","mouth/mouth-scale-horiz"];
const choices = {
  avatarStyle: ["traveler","artisan","guardian","scholar","ranger","engineer"],
  bodyStyle: ["athletic","slim","strong","average"],
  hairStyle: ["short","short2","short3","short4","long","curly","tied","bob","braid","afro","mohawk","cornrows","box_braids","shaved","buzz","waves","crop_taper"],
  outfitStyle: ["explorer","urban","artisan","guardian","scholar","sport"],
  companionStyle: ["none","fox","owl","robot","cat","hawk"],
  bannerStyle: ["aurora","tabriz-night","mountain","copper","royal"]
};
const colors = new Set(["#172b43","#233b57","#315a57","#5b365f","#6c3e32","#d7dce7","#f0c66c","#77e6d1","#86a9ff","#f28d76","#e8e4d8","#111827"]);
export function validateCharacterProfile(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("اطلاعات پروفایل معتبر نیست.");
  const allowed = new Set(["displayName","biography","avatarStyle","bodyStyle","hairStyle","hairColor","outfitStyle","outfitColor","accentColor","companionStyle","bannerStyle","profileVisibility","preferences"]);
  for (const key of Object.keys(input)) if (!allowed.has(key)) throw new Error("فیلد ناشناخته در پروفایل وجود دارد.");
  const value = {};
  const name = typeof input.displayName === "string" ? input.displayName.trim() : "";
  if (name.length < 2 || name.length > 40 || /[<>\u0000-\u001f]/.test(name)) throw new Error("نام نمایشی باید بین ۲ تا ۴۰ نویسه و بدون کد یا نشانهٔ HTML باشد.");
  value.displayName = name;
  const biography = typeof input.biography === "string" ? input.biography.trim() : "";
  if (biography.length > 280 || /[<>\u0000-\u0008]/.test(biography)) throw new Error("معرفی کوتاه حداکثر ۲۸۰ نویسه و متن ساده باشد.");
  value.biography = biography;
  for (const [field, list] of Object.entries(choices)) {
    const key = field[0].toLowerCase() + field.slice(1);
    const selected = input[key];
    if (selected !== undefined && !list.includes(selected)) throw new Error("انتخاب ظاهری نامعتبر است: " + key);
    value[key] = selected || ({
      avatarStyle:"traveler",bodyStyle:"athletic",hairStyle:"short",outfitStyle:"explorer",
      companionStyle:"none",bannerStyle:"aurora"
    })[key];
  }
  for (const key of ["hairColor","outfitColor","accentColor"]) {
    const selected = input[key] || ({hairColor:"#d7dce7",outfitColor:"#172b43",accentColor:"#77e6d1"})[key];
    if (!colors.has(selected)) throw new Error("رنگ انتخابی در پالت مجاز نیست.");
    value[key] = selected;
  }
  value.profileVisibility = input.profileVisibility === "public" ? "public" : "private";
  const preferences = input.preferences === undefined ? {} : input.preferences;
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences) ||
      Object.keys(preferences).some(key => !["showAchievements","showActivity","showBusiness","reducedMotion","soundEffects","faceSeed","careerInterests","profileMotto","featuredScenario","preferredTeamRole","playstyle","characterGender","characterAgeYears","characterEyeColor","characterSkinTint","characterFacialHair","characterAccessory","characterFaceModifiers"].includes(key)) ||
      Object.entries(preferences).some(([key,v]) => key === "faceSeed" ? !Number.isInteger(v) || v < 0 || v > 1000000000 : key === "careerInterests" ? !Array.isArray(v) || v.length > 3 || new Set(v).size !== v.length || v.some(id => !["city-systems","engineering","energy-industry","agriculture","digital-tech","trade-services"].includes(id)) : key === "profileMotto" ? typeof v !== "string" || v.length > 70 || /[<>\u0000-\u0008]/.test(v) : key === "featuredScenario" ? !["exploration","story","cooperative","creation","competition","survival"].includes(v) : key === "preferredTeamRole" ? !["scout","builder","strategist","support","trader","solo"].includes(v) : key === "playstyle" ? !["balanced","creative","social","tactical","explorer"].includes(v) : key === "characterGender" ? ![0,1].includes(v) : key === "characterAgeYears" ? !Number.isInteger(v) || v < 18 || v > 90 : key === "characterEyeColor" ? !["blue","bluegreen","brown","darkbrown","blackbrown","brownlight","deepblue","green","grey","ice","lightblue"].includes(v) : key === "characterSkinTint" ? !["#ffffff","#f0d7b8","#d9b08c","#b98158","#805437","#553321"].includes(v) : key === "characterFacialHair" ? !["none","stubble","mustache","mustache_stubble","goatee","short_beard","full_beard","long_beard"].includes(v) : key === "characterAccessory" ? !["none","helmet","open_face_helmet","visor","goggles","watch","tactical_vest","reflective_vest","gloves","sport_gloves","apron","headphones","camera","stethoscope","police_badge","medical_emblem","earpiece","sunglasses","beret","utility_belt"].includes(v) : key === "characterFaceModifiers" ? !v || typeof v !== "object" || Array.isArray(v) || Object.entries(v).some(([modifier,value]) => !allowedFaceModifierKeys.includes(modifier) || typeof value !== "number" || !Number.isFinite(value) || value < -1 || value > 1) : typeof v !== "boolean")) {
    throw new Error("تنظیمات پروفایل معتبر نیست.");
  }
  value.preferences = preferences;
  return value;
}
export function characterProfileDefaults(name) {
  return validateCharacterProfile({displayName:name || "شهروند ثریا"});
}
