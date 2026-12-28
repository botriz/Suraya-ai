let araModulePromise=null;
const value=(profile,camel,snake,fallback)=>profile?.[camel]??profile?.[snake]??fallback;
const presetFor=style=>({traveler:"The Adventurer",artisan:"The Chef",guardian:"The Bodyguard",scholar:"The Doctor",ranger:"The Explorer",engineer:"The Road Worker"}[style]||"The Adventurer");
const outfitFor=style=>({explorer:null,urban:"male_casualsuit01",artisan:"male_worksuit01",guardian:"male_elegantsuit01",scholar:"male_elegantsuit01",sport:"male_casualsuit04"}[style]??null);
const hairFor=style=>({short:"short01",long:"long01",curly:"afro01",tied:"ponytail01",shaved:"skin_cut"}[style]||"short01");
const bodyFor=style=>({athletic:{muscle:.72,weight:.42},slim:{muscle:.3,weight:.27},strong:{muscle:.92,weight:.68},average:{muscle:.5,weight:.5}}[style]||{muscle:.65,weight:.45});
export function createAraCharacterInput(profile={}){
 const avatarStyle=value(profile,"avatarStyle","avatar_style","traveler");
 const outfitStyle=value(profile,"outfitStyle","outfit_style","explorer");
 const bodyStyle=value(profile,"bodyStyle","body_style","athletic");
 const hairStyle=value(profile,"hairStyle","hair_style","short");
 const hairColor=value(profile,"hairColor","hair_color","#20242b");
 const outfitColor=value(profile,"outfitColor","outfit_color","#233b57");
 const displayName=value(profile,"displayName","display_name","Suraya Citizen");
 const prefs=profile.preferences||profile.profile_preferences||{};
 const body=bodyFor(bodyStyle);
 const gender=Number(prefs.characterGender??1)===0?0:1;
 const requestedAge=Number(prefs.characterAgeYears??25);
 const ageYears=Number.isInteger(requestedAge)&&requestedAge>=18&&requestedAge<=90?requestedAge:25;
 const params={name:displayName,gender,ageYears,muscle:body.muscle,weight:body.weight,hair:hairFor(hairStyle),hairTint:hairColor,hairColor,outfitTint:outfitColor,outfitPattern:"solid",skin:"auto",eyes:"darkbrown",expression:"neutral",faceBones:true,faceShapes:true,speechShapes:true,rig:"game",animations:true,weapon:"none",carry:"none"};
 const outfit=gender===1?outfitFor(outfitStyle):null;if(outfit)params.outfit=outfit;
 const input={kind:"ara-character",version:1,preset:presetFor(avatarStyle),newFace:Math.max(0,Math.min(1000000000,Number(prefs.faceSeed??1)||1)),params};
 return input;
}
export async function createAraCharacter(profile={},options={}){
 if(!araModulePromise)araModulePromise=import("https://cdn.jsdelivr.net/npm/ara3d@0.34.0/+esm");
 const module=await araModulePromise;
 if(typeof module.createCharacter!=="function")throw new Error("Ara 3D character generator is unavailable.");
 return module.createCharacter(createAraCharacterInput(profile),{
  detail:options.detail||"low",
  animations:options.animations||["idle"]
 });
}
