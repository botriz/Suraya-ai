import * as THREE from "three";
import {GLTFLoader} from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";
import {clone as cloneSkeleton} from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js";
import {createAraCharacter} from "./character-builder.js";

const $ = id => document.getElementById(id);
const encoder = new TextEncoder();
let sessionToken = sessionStorage.getItem("surayaGameSessionToken") || null;
let currentProfile = null;
let renderer = null, scene = null, camera = null, avatarRoot = null, companionRoot = null;
let humanModelTemplate=null,humanModelMixer=null,humanModelAction=null,araCharacterEnabled=false,araActiveCharacter=null,araBuildSequence=0,profileYaw=0,profileDragging=false,profileLastX=0;
let profileDirty = false;
let profileIdleAnimationName=null,profileSleepAnimationName=null,profileSitIdleAnimationName=null;
const defaults = {
 displayName:"شهروند ثریا",biography:"",avatarStyle:"traveler",bodyStyle:"athletic",hairStyle:"short",
 hairColor:"#d7dce7",outfitStyle:"explorer",outfitColor:"#172b43",accentColor:"#77e6d1",
 companionStyle:"none",bannerStyle:"aurora",profileVisibility:"private",
 preferences:{showAchievements:true,showActivity:false,showBusiness:false,reducedMotion:false,soundEffects:false,characterGender:1,characterAgeYears:25,characterEyeColor:"darkbrown",characterSkinTint:"#ffffff",characterFacialHair:"none",characterAccessory:"none",characterFaceModifiers:{"eyes/eye-scale":0,"nose/nose-scale-horiz":0,"chin/chin-width":0,"chin/chin-prominent":0,"cheek/cheek-bones":0,"mouth/mouth-scale-horiz":0}}
};
const faceModifierMap=[["faceEyeScale","eyes/eye-scale","faceEyeScaleValue"],["faceNoseWidth","nose/nose-scale-horiz","faceNoseWidthValue"],["faceChinWidth","chin/chin-width","faceChinWidthValue"],["faceChinProminence","chin/chin-prominent","faceChinProminenceValue"],["faceCheekBones","cheek/cheek-bones","faceCheekBonesValue"],["faceMouthWidth","mouth/mouth-scale-horiz","faceMouthWidthValue"]];
function readCharacterFaceModifiers(){const result={};for(const [id,key] of faceModifierMap){const input=$(id);if(input)result[key]=Math.max(-1,Math.min(1,(Number(input.value)-50)/50));}return result;}
function updateFaceModifierLabels(){for(const [id,,outputId] of faceModifierMap){const value=Number($(id)?.value??50),output=$(outputId);if(output)output.textContent=value<45?"کمتر":value>55?"بیشتر":"متعادل";}}
function setCharacterFaceModifiers(values={}){for(const [id,key] of faceModifierMap){const input=$(id);if(input){const value=Math.max(-1,Math.min(1,Number(values?.[key]??0)));input.value=String(Math.round((value+1)*50));}}updateFaceModifierLabels();}
const b64 = b => { let s=""; for(const x of new Uint8Array(b)) s+=String.fromCharCode(x); return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,""); };
const un64 = s => { const x=s.replace(/-/g,"+").replace(/_/g,"/"); return Uint8Array.from(atob(x+"=".repeat((4-x.length%4)%4)),c=>c.charCodeAt(0)); };
function status(id,message,error=false){const el=$(id);if(!el)return;el.textContent=message;el.classList.toggle("error",error);}
function openVaultDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open("suraya-identity-vault",1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function readVault(){const db=await openVaultDb();return new Promise((resolve,reject)=>{const tx=db.transaction("keys","readonly"),r=tx.objectStore("keys").get("primary");r.onsuccess=()=>{db.close();resolve(r.result||null)};r.onerror=()=>{db.close();reject(r.error)};});}
async function unlockVault(vault,password){
 if(!vault)throw Error("خزانهٔ هویت در این مرورگر پیدا نشد؛ ابتدا هویت بسازید یا پشتیبان را بازیابی کنید.");
 if(password.length<10)throw Error("رمز خزانه باید حداقل ۱۰ نویسه باشد.");
 const base=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveKey"]);
 const aes=await crypto.subtle.deriveKey({name:"PBKDF2",salt:un64(vault.salt),iterations:vault.iterations,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["decrypt"]);
 const pkcs8=await crypto.subtle.decrypt({name:"AES-GCM",iv:un64(vault.iv)},aes,un64(vault.ciphertext));
 const privateKey=await crypto.subtle.importKey("pkcs8",pkcs8,{name:"Ed25519"},false,["sign"]);
 const pub=await crypto.subtle.importKey("spki",un64(vault.publicKey),{name:"Ed25519"},true,["verify"]);
 const probe=encoder.encode("Suraya identity vault key-pair check"),sig=await crypto.subtle.sign({name:"Ed25519"},privateKey,probe);
 if(!await crypto.subtle.verify({name:"Ed25519"},pub,sig,probe))throw Error("کلیدهای خزانه با هم سازگار نیستند.");
 return {privateKey,vault};
}
async function proofMessage(challenge,purpose,payload){
 const canonical=JSON.stringify({protocol:"SURAYA-ID-V1",purpose,payload});
 const digest=await crypto.subtle.digest("SHA-256",encoder.encode(canonical));
 const prefix=encoder.encode("SURAYA-ID-V1\\0"),out=new Uint8Array(prefix.length+challenge.length+digest.byteLength);
 out.set(prefix);out.set(challenge,prefix.length);out.set(new Uint8Array(digest),prefix.length+challenge.length);return out;
}
async function signedProof(privateKey,vault,purpose,payload){
 const r=await fetch("/api/world/v1/identity/challenge",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({publicKey:vault.publicKey,purpose})});
 const challenge=await r.json();if(!r.ok)throw Error(challenge.error||"گرفتن چالش هویت ناموفق بود.");
 const message=await proofMessage(un64(challenge.challenge),purpose,payload);
 const signature=await crypto.subtle.sign({name:"Ed25519"},privateKey,message);
 return {challengeId:challenge.challengeId,challenge:challenge.challenge,signature:b64(signature)};
}
async function post(path,body){
 const headers={"Content-Type":"application/json"};if(sessionToken)headers.Authorization="Bearer "+sessionToken;
 const r=await fetch("/api/world/v1"+path,{method:"POST",headers,body:JSON.stringify(body)}),v=await r.json();
 if(!r.ok)throw Error(v.error||"درخواست ناموفق بود.");return v;
}
async function get(path){
 const headers={};if(sessionToken)headers.Authorization="Bearer "+sessionToken;
 const r=await fetch("/api/world/v1"+path,{headers}),v=await r.json();if(!r.ok)throw Error(v.error||"دریافت اطلاعات ناموفق بود.");return v;
}
async function establishSession(password){
 const vault=await readVault(),{privateKey}=await unlockVault(vault,password);
 const proof=await signedProof(privateKey,vault,"game-session",{});
 const result=await post("/game/session",proof);
 sessionToken=result.sessionToken;sessionStorage.setItem("surayaGameSessionToken",sessionToken);
 return result;
}
const fields=["displayName","biography","avatarStyle","bodyStyle","hairStyle","hairColor","outfitStyle","outfitColor","accentColor","companionStyle","bannerStyle","profileVisibility"];
function readForm(){
 const value={};for(const key of fields)value[key]=$(key).value;
 value.preferences={showAchievements:$("showAchievements").checked,showActivity:$("showActivity").checked,showBusiness:$("showBusiness").checked,reducedMotion:$("reducedMotion").checked,soundEffects:$("soundEffects").checked,characterGender:Number($("characterGender")?.value??1),characterAgeYears:Number($("characterAgeYears")?.value??25),characterEyeColor:$("characterEyeColor")?.value||"darkbrown",characterSkinTint:$("characterSkinTint")?.value||"#ffffff",characterFacialHair:$("characterFacialHair")?.value||"none",characterAccessory:$("characterAccessory")?.value||"none",characterFaceModifiers:readCharacterFaceModifiers(),faceSeed:Number(currentProfile?.preferences?.faceSeed??1),careerInterests:[...document.querySelectorAll("[data-career-interest]:checked")].map(input=>input.dataset.careerInterest),profileMotto:$("profileMotto")?.value||"",featuredScenario:$("featuredScenario")?.value||"exploration",preferredTeamRole:$("preferredTeamRole")?.value||"scout",playstyle:$("playstyle")?.value||"balanced"};
 return value;
}
function syncCharacterAppearanceFields(){const female=Number($("characterGender")?.value??1)===0;const field=$("facialHairField");if(field)field.hidden=female;}
function fillForm(p){
 for(const key of fields)if($(key))$(key).value=p[key]??defaults[key];
 const prefs=p.profile_preferences||p.preferences||defaults.preferences;
 for(const key of ["showAchievements","showActivity","showBusiness","reducedMotion","soundEffects"])$(key).checked=Boolean(prefs[key]??defaults.preferences[key]);if($("characterGender"))$("characterGender").value=String(prefs.characterGender??defaults.preferences.characterGender);if($("characterAgeYears"))$("characterAgeYears").value=String(prefs.characterAgeYears??defaults.preferences.characterAgeYears);for(const key of ["characterEyeColor","characterSkinTint","characterFacialHair","characterAccessory"])if($(key))$(key).value=prefs[key]??defaults.preferences[key];setCharacterFaceModifiers(prefs.characterFaceModifiers??defaults.preferences.characterFaceModifiers);syncCharacterAppearanceFields();
 const interests=new Set(Array.isArray(prefs.careerInterests)?prefs.careerInterests:[]);document.querySelectorAll("[data-career-interest]").forEach(input=>input.checked=interests.has(input.dataset.careerInterest));if($("profileMotto"))$("profileMotto").value=prefs.profileMotto||"";if($("featuredScenario"))$("featuredScenario").value=prefs.featuredScenario||"exploration";if($("preferredTeamRole"))$("preferredTeamRole").value=prefs.preferredTeamRole||"scout";if($("playstyle"))$("playstyle").value=prefs.playstyle||"balanced";updateShowcasePreview();updateCareerPathStatus();
}
function normalizeProfile(p){
 return {...p,displayName:p.display_name??p.displayName??defaults.displayName,
  biography:p.biography??"",avatarStyle:p.avatar_style??p.avatarStyle??defaults.avatarStyle,
  bodyStyle:p.body_style??p.bodyStyle??defaults.bodyStyle,hairStyle:p.hair_style??p.hairStyle??defaults.hairStyle,
  hairColor:p.hair_color??p.hairColor??defaults.hairColor,outfitStyle:p.outfit_style??p.outfitStyle??defaults.outfitStyle,
  outfitColor:p.outfit_color??p.outfitColor??defaults.outfitColor,accentColor:p.accent_color??p.accentColor??defaults.accentColor,
  companionStyle:p.companion_style??p.companionStyle??defaults.companionStyle,bannerStyle:p.banner_style??p.bannerStyle??defaults.bannerStyle,
  profileVisibility:p.profile_visibility??p.profileVisibility??"private",
  preferences:p.profile_preferences??p.preferences??defaults.preferences};
}
function paintProfile(raw){
 const p=normalizeProfile(raw);currentProfile=p;fillForm(p);
 const name=p.displayName||"شهروند ثریا";
 $("heroName").textContent=name;$("heroBio").textContent=p.biography||"شهروند جهان ثریا · در حال ساخت مسیر زندگی دیجیتال";
 $("heroLevel").textContent="سطح "+(p.level||1);$("heroRole").textContent=p.city_role||"شهروند";$("heroId").textContent="شناسه "+(p.public_id||"مستعار");
 $("statLevel").textContent=p.level??"—";$("statXp").textContent=p.total_xp??"—";$("statMissions").textContent=p.completed_missions??0;$("statBuilds").textContent=p.placed_buildings??0;
 for(const [id,value] of [["careerLevel",p.level??"—"],["careerXp",p.total_xp??"—"],["careerMissions",p.completed_missions??0],["careerBuilds",p.placed_buildings??0]])if($(id))$(id).textContent=value;
 if($("socialAlias"))$("socialAlias").textContent="شناسهٔ "+(p.public_id||"مستعار");
 if($("socialVisibility"))$("socialVisibility").textContent=p.profile_visibility==="public"?"پروفایل عمومی":"پروفایل خصوصی";
 const publicUrl=p.public_id?new URL("/world/citizen.html?id="+encodeURIComponent(p.public_id),location.origin).toString():"";
 if($("publicProfileLink")){$("publicProfileLink").href=publicUrl;$("publicProfileLink").hidden=p.profile_visibility!=="public"||!publicUrl;}
 if($("copyProfileLink")){$("copyProfileLink").disabled=p.profile_visibility!=="public"||!publicUrl;$("copyProfileLink").dataset.url=publicUrl;}
 $("summaryPending").textContent=p.pending_missions??0;$("summaryBuilds").textContent=p.placed_buildings??0;$("summaryRole").textContent=p.city_role||"شهروند";
 const nextStep=Number(p.pending_missions||0)>0?"چند فعالیت در انتظار بررسی شاهپر دارید؛ نتیجه و مسیر بعدی را در مأموریت‌ها ببینید.":Number(p.level||1)===1?"برای شروع، یک مأموریت ساده انتخاب کنید و با کشف شهر اولین گام پیشرفت را بردارید.":"به مسیر رشد خود ادامه دهید؛ مهارت‌ها و فعالیت‌های تازه را از مرکز مأموریت‌ها دنبال کنید.";if($("citizenNextStep"))$("citizenNextStep").textContent=nextStep;
 const prog=p.progress||{};const current=Number(prog.currentLevelXp||0),next=Number(prog.nextLevelXp||0);
 $("progressText").textContent="سطح "+(p.level||1)+" · "+(p.total_xp||0)+" امتیاز تجربهٔ تأییدشده";
 $("progressBar").style.width=Math.max(0,Math.min(100,current/Math.max(1,current+next)*100))+"%";
 $("progressNext").textContent="تا سطح بعد: "+next+" XP · آستانهٔ بعدی: "+(prog.nextLevelAt??"—");
 const achievements=$("achievements");achievements.replaceChildren();
 const level=Number(p.level||1);
 const items=[
  {level:1,title:"ورود به جهان",desc:"ساخت هویت و آغاز مسیر شهروندی"},
  {level:3,title:"شهروند فعال",desc:"رسیدن به سطح ۳"},
  {level:5,title:"متخصص نوپا",desc:"رسیدن به سطح ۵"},
  {level:10,title:"سازندهٔ جهان",desc:"رسیدن به سطح ۱۰"},
  {level:20,title:"استاد شهر",desc:"رسیدن به سطح ۲۰"}
 ];
 for(const item of items){const card=document.createElement("div");card.className="mini-card"+(level<item.level?" locked":"");const b=document.createElement("b");b.textContent=(level>=item.level?"✦ ":"🔒 ")+item.title;const s=document.createElement("small");s.textContent=item.desc+(level<item.level?" · قفل تا سطح "+item.level:" · باز شده");card.append(b,s);achievements.append(card);}
 updateAvatar(p);
}
function setBanner(style){
 const hero=document.querySelector(".hero");
 const gradients={
  aurora:"linear-gradient(112deg,#0d2132ef,#142b3de8 50%,#263454e8)",
  "tabriz-night":"linear-gradient(112deg,#10192f,#26345c 55%,#5a4771)",
  mountain:"linear-gradient(112deg,#102a2b,#24535a 55%,#384c5c)",
  copper:"linear-gradient(112deg,#2c1b19,#61402b 55%,#293246)",
  royal:"linear-gradient(112deg,#17152d,#39305f 55%,#68456b)"
 };
 hero.style.background=gradients[style]||gradients.aurora;
}
function makeMaterial(color,roughness=.65,metalness=0){return new THREE.MeshStandardMaterial({color,roughness,metalness});}
function mesh(geometry,material,parent,x,y,z){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function buildAvatar(p){
 if(!scene)return;
 if(avatarRoot)scene.remove(avatarRoot);
 if(companionRoot){scene.remove(companionRoot);companionRoot=null;}
 avatarRoot=new THREE.Group();scene.add(avatarRoot);
 humanModelMixer=null;humanModelAction=null;
 if(humanModelTemplate){
  const visual=cloneSkeleton(humanModelTemplate);
  const bounds=new THREE.Box3().setFromObject(visual),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  const scale=2.12/Math.max(size.y,.001),bodyFactor=p.bodyStyle==="slim"?.9:p.bodyStyle==="strong"?1.1:p.bodyStyle==="average"?.98:1;
  visual.scale.set(scale*bodyFactor,scale,scale*bodyFactor);
  visual.position.set(-center.x*scale*bodyFactor,-bounds.min.y*scale,-center.z*scale*bodyFactor);
  const skinTone=new THREE.Color(0xd5a47f);
  visual.traverse(object=>{
   if(!object.isMesh)return;
   object.castShadow=true;object.receiveShadow=true;
   const materials=Array.isArray(object.material)?object.material:[object.material];
   for(const material of materials){
    if(!material)continue;
    material.color=material.color?.clone?.()||new THREE.Color(0xffffff);
    const key=String(material.name||object.name||"").toLowerCase();
    if(/hair|beard|brow/.test(key))material.color.set(p.hairColor||defaults.hairColor);
    else if(/cloth|shirt|jacket|pants|trouser|outfit|fabric/.test(key))material.color.set(p.outfitColor||defaults.outfitColor);
    else if(/trim|accent|detail|accessor/.test(key))material.color.set(p.accentColor||defaults.accentColor);
    material.needsUpdate=true;
   }
  });
  avatarRoot.add(visual);
  if(humanModelTemplate.animations?.length){
   humanModelMixer=new THREE.AnimationMixer(visual);
   const idle=humanModelTemplate.animations.find(clip=>/idle/i.test(clip.name))||humanModelTemplate.animations[0];
   humanModelAction=humanModelMixer.clipAction(idle);humanModelAction.play();
  }
 }else{
  const skin=makeMaterial(0xd5a47f,.78),hair=makeMaterial(p.hairColor||"#d7dce7",.42),cloth=makeMaterial(p.outfitColor||"#172b43",.62),accent=makeMaterial(p.accentColor||"#77e6d1",.32,.25),dark=makeMaterial(0x101827,.65),eye=makeMaterial(0x162b39,.35);
  const scale=p.bodyStyle==="slim"?.88:p.bodyStyle==="strong"?1.14:p.bodyStyle==="average"?.98:1;
  const torso=mesh(new THREE.CapsuleGeometry(.36*scale,.72*scale,5,10),cloth,avatarRoot,0,1.42,0);torso.scale.set(1,.95,0.68);
  mesh(new THREE.SphereGeometry(.19,18,14),skin,avatarRoot,0,2.08,0);
  mesh(new THREE.CylinderGeometry(.09,.1,.16,12),skin,avatarRoot,0,1.99,0);
  const face=mesh(new THREE.SphereGeometry(.185,24,18),skin,avatarRoot,0,2.27,0);face.scale.set(.84,1.08,.88);
  mesh(new THREE.SphereGeometry(.195,18,10,0,Math.PI*2,0,Math.PI*.48),hair,avatarRoot,0,2.32,-.015);
  if(p.hairStyle==="long"||p.hairStyle==="tied"){const h=mesh(new THREE.CapsuleGeometry(.065,.34,4,8),hair,avatarRoot,.14,2.12,-.06);h.rotation.z=-.1;}
  else if(p.hairStyle==="curly"){for(let i=0;i<5;i++)mesh(new THREE.SphereGeometry(.07,10,8),hair,avatarRoot,(i-2)*.07,2.42,-.01);}
  else if(p.hairStyle==="shaved")hair.color.set(0x4d5360);
  for(const x of [-.072,.072])mesh(new THREE.SphereGeometry(.018,8,6),eye,avatarRoot,x,2.29,.155);
  mesh(new THREE.CapsuleGeometry(.045,.15,4,8),skin,avatarRoot,0,2.19,.17);
  const armGeo=new THREE.CapsuleGeometry(.085,.55,4,8),legGeo=new THREE.CapsuleGeometry(.105,.62,4,8);
  for(const side of [-1,1]){
   const arm=mesh(armGeo,cloth,avatarRoot,side*.34,1.48,0);arm.rotation.z=side*-.12;
   mesh(new THREE.SphereGeometry(.075,10,8),skin,avatarRoot,side*.37,1.12,.01);
   const leg=mesh(legGeo,dark,avatarRoot,side*.14,.55,0);leg.rotation.z=side*.02;
   mesh(new THREE.BoxGeometry(.2,.1,.34),accent,avatarRoot,side*.14,.12,.08);
   const shoulder=mesh(new THREE.SphereGeometry(.12,12,10),accent,avatarRoot,side*.32,1.78,0);shoulder.scale.set(1,.65,1);
  }
  mesh(new THREE.BoxGeometry(.39,.07,.07),accent,avatarRoot,0,1.7,.24);
  if(p.avatarStyle==="guardian"){const cape=mesh(new THREE.ConeGeometry(.34,.75,4),accent,avatarRoot,0,1.2,-.25);cape.rotation.x=Math.PI;}
  else if(p.avatarStyle==="engineer")mesh(new THREE.BoxGeometry(.28,.11,.08),accent,avatarRoot,0,1.48,.24);
  else if(p.avatarStyle==="scholar")mesh(new THREE.CylinderGeometry(.19,.21,.08,18),accent,avatarRoot,0,2.48,0);
 }
 avatarRoot.position.y=-.12;
 if(p.companionStyle!=="none"){
  companionRoot=new THREE.Group();scene.add(companionRoot);companionRoot.position.set(.9,.35,.15);
  const bodyColor=p.companionStyle==="fox"?0xd77b3f:p.companionStyle==="owl"?0x9a8b76:p.companionStyle==="cat"?0x778a9a:p.companionStyle==="hawk"?0x7d8d9c:0x57c9ca;
  const cm=makeMaterial(bodyColor,.55),white=makeMaterial(0xf4eee2,.6);
  mesh(new THREE.SphereGeometry(.22,16,12),cm,companionRoot,0,.2,0);
  mesh(new THREE.SphereGeometry(.14,16,12),cm,companionRoot,0,.48,0);
  for(const x of [-.1,.1])mesh(new THREE.ConeGeometry(.07,.18,8),cm,companionRoot,x,.62,0);
  mesh(new THREE.SphereGeometry(.025,8,8),white,companionRoot,-.05,.5,.12);
  mesh(new THREE.SphereGeometry(.025,8,8),white,companionRoot,.05,.5,.12);
 }
 setBanner(p.bannerStyle||"aurora");
}
function initAvatar(){
 const canvas=$("avatarStage");
 try{
  scene=new THREE.Scene();scene.background=new THREE.Color(0x162b40);scene.fog=new THREE.Fog(0x162b40,7,18);
  camera=new THREE.PerspectiveCamera(32,1,.1,50);camera.position.set(0,2.4,6.8);camera.lookAt(0,1.25,0);
  renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"low-power"});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.35));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
  scene.add(new THREE.HemisphereLight(0xc9f4ff,0x263044,2.2));
  const key=new THREE.DirectionalLight(0xffe6c6,3);key.position.set(-3,6,5);scene.add(key);
  const rim=new THREE.DirectionalLight(0x74d9ff,2);rim.position.set(3,3,-4);scene.add(rim);
  const floor=mesh(new THREE.CylinderGeometry(1.35,1.5,.12,48),makeMaterial(0x243b51,.45,.45),scene,0,-.02,0);
  const ring=mesh(new THREE.TorusGeometry(1.22,.018,8,64),makeMaterial(0x80e8d3,.25,.7),scene,0,.05,0);ring.rotation.x=Math.PI/2;
  buildAvatar(defaults);
  const resize=()=>{const w=canvas.clientWidth||300,h=canvas.clientHeight||260;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};
  new ResizeObserver(resize).observe(canvas);resize();
  const clock=new THREE.Clock();
  const animate=()=>{requestAnimationFrame(animate);const delta=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;if(avatarRoot){avatarRoot.rotation.y=profileYaw+(profileDragging?0:Math.sin(t*.25)*.08);avatarRoot.position.y=-.12+Math.sin(t*1.6)*.025;}if(humanModelMixer)humanModelMixer.update(delta);araActiveCharacter?.update?.(delta);if(companionRoot){companionRoot.position.y=.35+Math.sin(t*2)*.05;companionRoot.rotation.y=Math.sin(t*.7)*.25;}renderer.render(scene,camera);};
  animate();
  canvas.addEventListener("pointerdown",event=>{profileDragging=true;profileLastX=event.clientX;canvas.setPointerCapture?.(event.pointerId);});
  canvas.addEventListener("pointermove",event=>{if(!profileDragging)return;profileYaw+=(event.clientX-profileLastX)*.012;profileLastX=event.clientX;});
  const stopDrag=()=>{profileDragging=false;};canvas.addEventListener("pointerup",stopDrag);canvas.addEventListener("pointercancel",stopDrag);canvas.addEventListener("lostpointercapture",stopDrag);
  canvas.addEventListener("wheel",event=>{event.preventDefault();camera.position.z=Math.max(4.6,Math.min(9,camera.position.z+Math.sign(event.deltaY)*.35));},{passive:false});
 }catch(error){const ctx=canvas.getContext("2d");if(ctx){ctx.fillStyle="#13283c";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#b8f5e8";ctx.font="14px sans-serif";ctx.fillText("پیش‌نمایش سه‌بعدی در این دستگاه در دسترس نیست",12,40);}}
}
async function regenerateAraProfileCharacter(profile){
 if(!araCharacterEnabled||!scene)return false;
 const sequence=++araBuildSequence;
 status("profileStatus","در حال ساخت چهره و بدن اختصاصی با مدل انسانی…");
 window.__surayaProfileCharacterStatus={status:"building",engine:"ara3d"};
 const mobile=matchMedia("(max-width:700px)").matches;
 const hero=await createAraCharacter(profile,{detail:mobile?"medium":"high",animations:["idle","walk","run","jump_start","jump_air","jump_land","sit_down","sit_idle","stand_up","lie_down","sleep","get_up_from_back","climb_ladder_up","climb_ladder_down","ledge_hang","ledge_climb_up","talk_gestures","wave","cheer","laugh","clap","dance_groove","dance_party_bounce","thumbs_up","bow","punch_combo","kick_front","kick_roundhouse","slide_tackle","standing_tackle","vault_over","roll_forward","dodge_left","dodge_right","block"]});
 if(sequence!==araBuildSequence){hero.dispose?.();return false;}
 if(avatarRoot)scene.remove(avatarRoot);
 if(companionRoot){scene.remove(companionRoot);companionRoot=null;}
 if(araActiveCharacter)araActiveCharacter.dispose?.();
 araActiveCharacter=hero;
 avatarRoot=new THREE.Group();scene.add(avatarRoot);
 const visual=hero.scene;
 const bounds=new THREE.Box3().setFromObject(visual),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 const scale=2.12/Math.max(size.y,.001);visual.scale.setScalar(scale);visual.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
 avatarRoot.add(visual);
 humanModelMixer=new THREE.AnimationMixer(visual);
 bindProfileAnimationReturn(hero.animations||[]);renderProfileAnimationControls(hero.animations||[]);
 const idle=hero.clip?.("idle")||hero.animations?.find(clip=>/idle/i.test(clip.name));
 if(idle){humanModelAction=humanModelMixer.clipAction(idle);humanModelAction.play();}
 if(profile.companionStyle!=="none"){
  companionRoot=new THREE.Group();scene.add(companionRoot);companionRoot.position.set(.9,.35,.15);
  const color=profile.companionStyle==="fox"?0xd77b3f:profile.companionStyle==="owl"?0x9a8b76:profile.companionStyle==="cat"?0x778a9a:profile.companionStyle==="hawk"?0x7d8d9c:0x57c9ca;
  const material=makeMaterial(color,.55),white=makeMaterial(0xf4eee2,.6);
  mesh(new THREE.SphereGeometry(.22,16,12),material,companionRoot,0,.2,0);mesh(new THREE.SphereGeometry(.14,16,12),material,companionRoot,0,.48,0);
  for(const x of [-.1,.1])mesh(new THREE.ConeGeometry(.07,.18,8),material,companionRoot,x,.62,0);
  mesh(new THREE.SphereGeometry(.025,8,8),white,companionRoot,-.05,.5,.12);mesh(new THREE.SphereGeometry(.025,8,8),white,companionRoot,.05,.5,.12);
 }
 setBanner(profile.bannerStyle||"aurora");
 const stageLabel=document.querySelector(".stage-label");if(stageLabel)stageLabel.textContent="شخصیت انسانی اختصاصی · قابل چرخش و بزرگ‌نمایی";
 status("profileStatus","مدل انسانی و ظاهر انتخابی آماده شد.");
 window.__surayaProfileCharacterStatus={status:"generated",engine:"ara3d",detail:mobile?"medium":"high",animations:hero.animations?.map(clip=>clip.name)||[]};
 return true;
}
async function loadProfileHumanModel(){
 if(araCharacterEnabled&&araBuildSequence>0)return;
 try{
  araCharacterEnabled=true;
  await regenerateAraProfileCharacter(currentProfile||defaults);
  return;
 }catch(error){console.warn("Ara character builder unavailable; loading the published human GLB fallback.",error);window.__surayaProfileCharacterStatus={status:"fallback-glb",engine:"published-glb"};araCharacterEnabled=false;}
 try{
  const loader=new GLTFLoader();
  const response=await fetch("/world/assets/characters/suraya-human.glb",{method:"HEAD",cache:"no-store"});
  if(!response.ok)throw new Error("مدل انسانی هنوز در دسترس نیست.");
  const gltf=await loader.loadAsync("/world/assets/characters/suraya-human.glb");
  humanModelTemplate=gltf.scene;humanModelTemplate.animations=gltf.animations||[];
  buildAvatar(currentProfile||defaults);bindProfileAnimationReturn(gltf.animations||[]);renderProfileAnimationControls(gltf.animations||[]);
  const stageLabel=document.querySelector(".stage-label");if(stageLabel)stageLabel.textContent="مدل انسانی سه‌بعدی ثریا · پیش‌نمایش زنده";
  window.__surayaProfileCharacterStatus={status:"fallback-glb",engine:"published-glb",animations:gltf.animations?.map(clip=>clip.name)||[]};
 }catch(error){window.__surayaProfileCharacterStatus={status:"fallback-procedural",engine:"procedural"};console.warn("Profile human model unavailable; procedural preview remains active.",error);}
}
const profileAnimationLabels=[
 ["idle",/idle/i,"ایستادن"],
 ["walk",/walk|walking/i,"راه‌رفتن"],
 ["run",/run|running|sprint/i,"دویدن"],
 ["jump",/jump|leap/i,"پرش"],
 ["sitDown",/sit_down/i,"نشستن روی صندلی"],
 ["sit",/sit_idle/i,"حالت نشسته"],
 ["standUp",/stand_up/i,"بلندشدن"],
 ["lieDown",/lie_down/i,"درازکشیدن"],
 ["sleep",/sleep/i,"خواب"],
 ["getUp",/get_up_from_back/i,"بلندشدن از زمین"],
 ["climbUp",/climb_ladder_up/i,"بالارفتن از نردبان"],
 ["climbDown",/climb_ladder_down/i,"پایین‌آمدن از نردبان"],
 ["ledgeHang",/ledge_hang/i,"آویزان‌شدن از لبه"],
 ["ledgeClimb",/ledge_climb_up/i,"بالارفتن از لبه"],
 ["wave",/wave/i,"دست تکان‌دادن"],
 ["talk",/talk_gestures/i,"گفت‌وگو"],
 ["cheer",/cheer/i,"تشویق"],
 ["laugh",/laugh/i,"خندیدن"],
 ["clap",/clap/i,"دست‌زدن"],
 ["dance",/dance_groove|dance_party_bounce/i,"رقص"],
 ["thumbsUp",/thumbs_up/i,"تأیید"],
 ["bow",/bow/i,"تعظیم"],
 ["punch",/punch/i,"مشت"],
 ["kick",/kick/i,"لگد"],
 ["tackle",/tackle/i,"تکل"],
 ["vault",/vault/i,"عبور آکروباتیک"],
 ["roll",/roll/i,"غلت"],
 ["dodge",/dodge_left|dodge_right/i,"جا خالی"],
 ["block",/block/i,"دفاع"]
];
function bindProfileAnimationReturn(clips){
 const available=clips||[];
 profileIdleAnimationName=available.find(clip=>/^idle$/i.test(String(clip.name||"")))?.name||available.find(clip=>/idle/i.test(String(clip.name||"")))?.name||null;
 profileSleepAnimationName=available.find(clip=>/sleep/i.test(String(clip.name||"")))?.name||null;
 profileSitIdleAnimationName=available.find(clip=>/sit_idle/i.test(String(clip.name||"")))?.name||null;
 const boundMixer=humanModelMixer;
 if(!boundMixer||!profileIdleAnimationName)return;
 boundMixer.addEventListener("finished",event=>{
  if(boundMixer!==humanModelMixer||event.action!==humanModelAction)return;
  const name=event.action.getClip().name;
  if(/lie_down/i.test(name)&&profileSleepAnimationName)playProfileAnimation(profileSleepAnimationName);
  else if(/sit_down/i.test(name)&&profileSitIdleAnimationName)playProfileAnimation(profileSitIdleAnimationName);
  else if(/punch|kick|tackle|vault|roll|dodge|block|jump|stand_up|get_up|ledge_climb|clap|thumbs_up|bow/i.test(name))playProfileAnimation(profileIdleAnimationName);
 });
}
const profileAnimationGroups={idle:"حرکت پایه",walk:"حرکت پایه",run:"حرکت پایه",jump:"حرکت پایه",sitDown:"استراحت",sit:"استراحت",standUp:"استراحت",lieDown:"استراحت",sleep:"استراحت",getUp:"استراحت",climbUp:"صعود و پارکور",climbDown:"صعود و پارکور",ledgeHang:"صعود و پارکور",ledgeClimb:"صعود و پارکور",wave:"تعامل اجتماعی",talk:"تعامل اجتماعی",cheer:"تعامل اجتماعی",laugh:"تعامل اجتماعی",clap:"تعامل اجتماعی",dance:"تعامل اجتماعی",thumbsUp:"تعامل اجتماعی",bow:"تعامل اجتماعی",punch:"مبارزه و دفاع",kick:"مبارزه و دفاع",tackle:"مبارزه و دفاع",vault:"مبارزه و دفاع",roll:"مبارزه و دفاع",dodge:"مبارزه و دفاع",block:"مبارزه و دفاع"};
function renderProfileAnimationControls(clips){
 const panel=$("avatarAnimationPanel"),select=$("avatarAnimationSelect"),play=$("avatarAnimationPlay"),label=$("avatarAnimationStatus");
 if(!panel||!select||!play)return;
 select.replaceChildren();
 const available=Array.isArray(clips)?clips.filter(clip=>clip&&typeof clip.name==="string"):[];
 const chosen=[],groups=new Map();
 for(const [key,pattern,title] of profileAnimationLabels){
  const clip=available.find(item=>pattern.test(item.name));
  if(!clip||chosen.some(item=>item.name===clip.name))continue;
  const category=profileAnimationGroups[key]||"حرکت‌ها";
  let group=groups.get(category);
  if(!group){group=document.createElement("optgroup");group.label=category;groups.set(category,group);select.append(group);}
  const option=document.createElement("option");option.value=clip.name;option.textContent=title;group.append(option);
  chosen.push({name:clip.name,title});
 }
 if(!chosen.length&&available.length){const option=document.createElement("option");option.value=available[0].name;option.textContent="حرکت اصلی";select.append(option);chosen.push({name:option.value,title:option.textContent});}
 if(!chosen.length){panel.hidden=true;if(label)label.textContent="برای این مدل، حرکت جداگانه‌ای در فایل سه‌بعدی ثبت نشده است.";return;}
 panel.hidden=false;
 select.value=profileIdleAnimationName&&chosen.some(item=>item.name===profileIdleAnimationName)?profileIdleAnimationName:chosen[0].name;
 play.onclick=()=>playProfileAnimation(select.value);
 if(label)label.textContent=chosen.length+" حرکت واقعی در دسته‌بندی‌های حرکتی بارگذاری شد.";
}
function playProfileAnimation(name){
 const clips=araActiveCharacter?.animations||humanModelTemplate?.animations||[];
 const clip=clips.find(item=>item.name===name);
 if(!clip||!humanModelMixer){status("avatarAnimationStatus","این حرکت در مدل فعلی موجود نیست.",true);return;}
 const next=humanModelMixer.clipAction(clip);
 const oneShot=/punch|kick|tackle|vault|roll|dodge|block|jump|lie_down|sit_down|stand_up|get_up|ledge_climb|clap|thumbs_up|bow/i.test(name);
 next.setLoop(oneShot?THREE.LoopOnce:THREE.LoopRepeat,oneShot?1:Infinity);
 next.clampWhenFinished=oneShot;
 if(humanModelAction&&humanModelAction!==next)humanModelAction.fadeOut(.16);
 next.reset().fadeIn(.16).play();humanModelAction=next;
 const select=$("avatarAnimationSelect");
 if(select&&[...select.options].some(option=>option.value===name))select.value=name;
 const label=select?.selectedOptions?.[0]?.textContent||name;
 status("avatarAnimationStatus","حرکت «"+label+"» فعال شد.");
}
function updateAvatar(p){if(!scene)initAvatar();if(araCharacterEnabled){regenerateAraProfileCharacter(p).catch(error=>{console.warn("Character regeneration failed.",error);araCharacterEnabled=false;status("profileStatus","مولد آنلاین موقتاً در دسترس نیست؛ پیش‌نمایش جایگزین حفظ می‌شود.",true);if(!humanModelTemplate)loadProfileHumanModel();});}else if(scene)buildAvatar(p);}
function markDirty(){profileDirty=true;}
const characterAppearanceFields=["characterGender","characterAgeYears","characterEyeColor","characterSkinTint","characterFacialHair","characterAccessory","faceEyeScale","faceNoseWidth","faceChinWidth","faceChinProminence","faceCheekBones","faceMouthWidth"];
for(const id of [...fields,"showAchievements","showActivity","showBusiness","reducedMotion","soundEffects",...characterAppearanceFields]){$(id)?.addEventListener("change",()=>{if(id==="characterGender")syncCharacterAppearanceFields();markDirty();if(fields.includes(id)||characterAppearanceFields.includes(id)){const p=readForm();updateAvatar(p);$("heroName").textContent=p.displayName;$("heroBio").textContent=p.biography;}});}
for(const [id] of faceModifierMap)$(id)?.addEventListener("input",updateFaceModifierLabels);
function renderCareerSkillTree(data){
 const root=$("careerSkillTree");if(!root)return;
 root.replaceChildren();
 const selected=(data.paths||[]).filter(path=>path.selected);
 if(!selected.length){
  const empty=document.createElement("p");empty.className="muted";empty.textContent="ابتدا حداکثر سه مسیر مهارتی را در بالا انتخاب و ذخیره کنید تا درخت اختصاصی آن‌ها نمایش داده شود.";
  root.append(empty);status("careerTreeStatus","هنوز مسیری انتخاب نشده");return;
 }
 for(const path of selected){
  const track=document.createElement("section");track.className="career-track";
  const heading=document.createElement("h3");heading.textContent=path.icon+" "+path.title;track.append(heading);
  const summary=document.createElement("p");summary.textContent=path.summary;track.append(summary);
  const list=document.createElement("div");list.className="career-skill-list";
  for(const skill of path.skills||[]){
   const item=document.createElement("article");item.className="career-skill "+(skill.status==="available"?"available":"locked");
   const title=document.createElement("b");title.textContent=skill.order+". "+skill.title;item.append(title);
   const desc=document.createElement("small");desc.textContent=skill.description;item.append(desc);
   const state=document.createElement("small");state.className="skill-state";
   state.textContent=skill.completed?"تکمیل‌شده":skill.status==="available"?"آمادهٔ شروع آموزش":"قفل · سطح "+skill.minLevel+" و "+skill.minXp+" XP لازم"+(skill.order>1?"؛ تکمیل مهارت قبلی نیز لازم است":"");
   item.append(state);list.append(item);
  }
  track.append(list);root.append(track);
 }
 const count=selected.reduce((sum,path)=>sum+(path.skills||[]).filter(skill=>skill.status==="available").length,0);
 status("careerTreeStatus",selected.length+" مسیر · "+count+" مهارت آمادهٔ شروع");
}
function renderSkillCredentials(data){
 const root=$("skillCredentials");if(!root)return;
 root.replaceChildren();
 const rows=Array.isArray(data.credentials)?data.credentials:[];
 if(!rows.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="هنوز سابقهٔ مهارتی ثبت نشده است. با انجام مأموریت‌های مسیر شغلی و تأیید شاهپر، سوابق معتبر اینجا نمایش داده می‌شوند.";root.append(empty);status("credentialStatus","هنوز رکوردی وجود ندارد.");return;}
 for(const item of rows){
  const card=document.createElement("article");card.className="career-skill "+(item.status==="active"?"available":"locked");
  const skillNames={"systems-thinking":"تفکر سیستمی","public-safety":"ایمنی عمومی","resource-planning":"برنامه‌ریزی منابع","urban-operations":"عملیات شهری","math-foundations":"ریاضی کاربردی","technical-drawing":"نقشه‌خوانی و ترسیم","materials-and-structures":"مصالح و سازه","business-planning":"برنامه‌ریزی کسب‌وکار"};const pathNames={"city-systems":"مدیریت و خدمات شهری","engineering":"مهندسی و ساخت‌وساز","energy-industry":"انرژی و صنعت","agriculture":"کشاورزی و دامپروری","digital-tech":"فناوری و هوش مصنوعی","trade-services":"تجارت و خدمات"};
  const title=document.createElement("b");title.textContent=skillNames[item.skillKey]||String(item.skillKey||"مهارت");
  const path=document.createElement("small");path.textContent="مسیر: "+(pathNames[item.careerPath]||String(item.careerPath||"—"))+" · مرحلهٔ "+Number(item.pathwayStage||0);
  const state=document.createElement("span");state.className="skill-state";state.textContent=item.status==="active"?"تأییدشده توسط شاهپر":"لغوشده با ثبت دلیل";
  const date=document.createElement("small");date.textContent="تاریخ ثبت: "+(item.issuedAt?new Date(item.issuedAt).toLocaleDateString("fa-IR"):"—");
  card.append(title,path,state,date);
  if(item.status==="revoked"&&item.revocationReason){const reason=document.createElement("small");reason.textContent="دلیل ثبت‌شده: "+String(item.revocationReason);card.append(reason);}
  root.append(card);
 }
 status("credentialStatus",rows.length+" رکورد پیشرفت مهارتی · بدون ارزش مالی یا قابلیت انتقال");
}
async function loadSkillCredentials(){
 try{const data=await get("/game/skill-credentials");renderSkillCredentials(data);}
 catch(error){status("credentialStatus",error.message,true);}
}
async function loadCareerSkillTree(){
 try{const data=await get("/game/career-pathways");renderCareerSkillTree(data);}
 catch(error){status("careerTreeStatus",error.message,true);}
}
function updateShowcasePreview(){
 const labels={scenario:{exploration:"اکتشاف و ماجراجویی",story:"داستان و انتخاب‌های روایی",cooperative:"همکاری و تیم‌سازی",creation:"ساخت‌وساز و توسعهٔ شهر",competition:"رقابت و چالش مهارتی",survival:"بقا و مدیریت منابع"},role:{scout:"پیشاهنگ و کاوشگر",builder:"سازنده و مهندس",strategist:"طراح راهبرد",support:"پشتیبان گروه",trader:"بازرگان و مذاکره‌کننده",solo:"بازی مستقل"},style:{balanced:"متعادل",creative:"خلاق و سازنده",social:"اجتماعی و گروهی",tactical:"راهبردی و تاکتیکی",explorer:"اکتشاف‌محور"}};
 const motto=$("profileMotto")?.value.trim()||"";const scenario=$("featuredScenario")?.value||"exploration",role=$("preferredTeamRole")?.value||"scout",style=$("playstyle")?.value||"balanced";
 const preview=$("showcasePreview");if(preview)preview.textContent=[motto,labels.scenario[scenario],labels.role[role],labels.style[style]].filter(Boolean).join(" · ");
}
for(const id of ["profileMotto","featuredScenario","preferredTeamRole","playstyle"])$(id)?.addEventListener("input",updateShowcasePreview);
$("saveShowcase")?.addEventListener("click",async()=>{if(!currentProfile){status("showcaseStatus","ابتدا وارد حساب شهروندی شوید.",true);return;}await saveProfile();if(!profileDirty)status("showcaseStatus","کارت معرفی در پروفایل شهروند ذخیره شد.");});

function renderWalletHistory(entries){
 const root=$("walletHistory");if(!root)return;root.replaceChildren();
 if(!Array.isArray(entries)||!entries.length){const empty=document.createElement("p");empty.className="muted wallet-empty";empty.textContent="هنوز تراکنشی ثبت نشده است.";root.append(empty);return;}
 for(const entry of entries){
  const row=document.createElement("div");row.className="wallet-entry";
  const amount=BigInt(entry.amount_ana||"0"),incoming=amount>0n;
  const detail=document.createElement("div"),title=document.createElement("b"),meta=document.createElement("small"),value=document.createElement("strong");
  title.textContent=incoming?"دریافت از "+(entry.counterparty_alias||"شهروند"):"ارسال به "+(entry.counterparty_alias||"شهروند");
  meta.textContent=[entry.memo||"",entry.created_at?new Date(entry.created_at).toLocaleString("fa-IR"):""].filter(Boolean).join(" · ");
  value.className=incoming?"amount incoming":"amount outgoing";
  value.textContent=(incoming?"+":"−")+new Intl.NumberFormat("fa-IR").format(Number(incoming?amount:-amount))+" آنا";
  detail.append(title,meta);row.append(detail,value);root.append(row);
 }
}
async function loadWallet(){
 if(!$("walletBalance"))return;
 const reload=$("walletReload");if(reload)reload.disabled=true;
 const transferControl=$("walletTransfer");if(transferControl)transferControl.disabled=true;
 try{
  const [summary,history]=await Promise.all([get("/wallet"),get("/wallet/history?limit=20")]);
  const wallet=summary.wallet||{};
  const balance=BigInt(wallet.balanceAna||"0");
  status("walletTransferStatus","");
  const virtualOnly=wallet.assetCode==="ANA"&&wallet.financialValue===false&&wallet.redeemable===false;
  if(!virtualOnly)throw Error("مشخصات ایمن کیف پول آنا تأیید نشد؛ انتقال غیرفعال ماند.");
  $("walletBalance").textContent=new Intl.NumberFormat("fa-IR").format(Number(balance))+" آنا";
  $("walletStatus").textContent=summary.notice||"کیف پول مجازی آماده است.";
  $("walletAccountState").textContent="وضعیت حساب: "+(wallet.accountStatus==="active"?"فعال":"غیرفعال");
  $("walletLedgerCount").textContent="تعداد ثبت‌ها: "+new Intl.NumberFormat("fa-IR").format(wallet.ledgerEntries||0);
  const transfer=$("walletTransfer");if(transfer)transfer.disabled=balance<1n||wallet.accountStatus!=="active"||!virtualOnly;
  if(balance===0n)status("walletTransferStatus","موجودی فعلی صفر است؛ صدور پاداش آنا هنوز فعال نشده است.");
  renderWalletHistory(history.entries||[]);
 }catch(error){
  $("walletBalance").textContent="— آنا";$("walletAccountState").textContent="وضعیت حساب: نامشخص";
  $("walletLedgerCount").textContent="تعداد ثبت‌ها: —";if($("walletTransfer"))$("walletTransfer").disabled=true;
  status("walletStatus",error.message,true);
  renderWalletHistory([]);
 }finally{if(reload)reload.disabled=false;}
}
$("walletReload")?.addEventListener("click",loadWallet);
$("walletTransfer")?.addEventListener("click",async()=>{
 const button=$("walletTransfer");if(!sessionToken){status("walletTransferStatus","ابتدا وارد حساب شهروندی شوید.",true);return;}
 const recipientPublicId=$("walletRecipient").value.trim(),amountAna=Number($("walletAmount").value),memo=$("walletMemo").value.trim();
 if(!/^[A-Za-z0-9_-]{8,100}$/.test(recipientPublicId)){status("walletTransferStatus","شناسهٔ عمومی دریافت‌کننده معتبر نیست.",true);return;}
 if(!Number.isSafeInteger(amountAna)||amountAna<1||amountAna>1000000){status("walletTransferStatus","مقدار باید عدد صحیحی بین ۱ تا ۱٬۰۰۰٬۰۰۰ آنا باشد.",true);return;}
 if(memo.length>140){status("walletTransferStatus","یادداشت انتقال حداکثر ۱۴۰ نویسه است.",true);return;}
 button.disabled=true;status("walletTransferStatus","در حال ثبت انتقال مجازی…");
 try{
  const response=await fetch("/api/world/v1/wallet/transfer",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+sessionToken,"Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({recipientPublicId,amountAna,memo})});
  const result=await response.json();if(!response.ok)throw Error(result.error||"انتقال آنا انجام نشد.");
  $("walletRecipient").value="";$("walletAmount").value="";$("walletMemo").value="";
  status("walletTransferStatus","انتقال "+new Intl.NumberFormat("fa-IR").format(amountAna)+" آنا به "+(result.recipientAlias||"شهروند")+" ثبت شد.");
  await loadWallet();
 }catch(error){status("walletTransferStatus",error.message,true);}finally{button.disabled=false;await loadWallet();}
});
async function loadProfile(){
 const data=await get("/game/profile");paintProfile(data.profile);await Promise.all([loadCareerSkillTree(),loadSkillCredentials()]);
 $("loginGate").style.display="none";status("loginStatus","پروفایل بارگذاری شد.");
 loadWallet().catch(error=>status("walletStatus",error.message,true));
 loadProfileHumanModel().catch(error=>console.warn("Profile character generation will use its fallback.",error));
}
$("loginBtn").addEventListener("click",async()=>{
 const button=$("loginBtn");button.disabled=true;status("loginStatus","در حال بازکردن خزانه و ایجاد نشست امن…");
 try{await establishSession($("vaultPassword").value);await loadProfile();}
 catch(error){status("loginStatus",error.message,true);}
 finally{button.disabled=false;}
});
const CAREER_PATH_IDS=new Set(["city-systems","engineering","energy-industry","agriculture","digital-tech","trade-services"]);
function updateCareerPathStatus(message){
 const selected=[...document.querySelectorAll("[data-career-interest]:checked")];
 const statusEl=$("careerPathStatus");if(statusEl)statusEl.textContent=message||selected.length+" از ۳ مسیر انتخاب شده";
 document.querySelectorAll("[data-career-interest]").forEach(input=>{const label=input.closest(".career-path");if(label)label.classList.toggle("selected",input.checked);});
}
document.querySelectorAll("[data-career-interest]").forEach(input=>input.addEventListener("change",()=>{
 const selected=[...document.querySelectorAll("[data-career-interest]:checked")];
 if(selected.length>3){input.checked=false;updateCareerPathStatus("حداکثر سه مسیر قابل انتخاب است.");return;}
 if(!CAREER_PATH_IDS.has(input.dataset.careerInterest)){input.checked=false;updateCareerPathStatus("شناسهٔ مسیر معتبر نیست.");return;}
 markDirty();updateCareerPathStatus();
}));
async function saveProfile(){
 const button=$("saveProfile");button.disabled=true;status("profileStatus","در حال ذخیرهٔ تغییرات…");
 try{const result=await fetch("/api/world/v1/game/profile",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionToken},body:JSON.stringify(readForm())});
 const value=await result.json();if(!result.ok)throw Error(value.error||"ذخیرهٔ پروفایل ناموفق بود.");
 profileDirty=false;status("profileStatus","تغییرات پروفایل ذخیره شد.");await loadProfile();
 }catch(error){status("profileStatus",error.message,true);}finally{button.disabled=false;}
}
$("saveProfile").addEventListener("click",saveProfile);
$("saveCareerPaths")?.addEventListener("click",async()=>{
 if(!currentProfile){status("careerPathStatus","ابتدا وارد حساب شهروندی شوید.",true);return;}
 const button=$("saveCareerPaths");button.disabled=true;updateCareerPathStatus("در حال ذخیرهٔ انتخاب‌ها…");
 await saveProfile();button.disabled=false;
 if(!profileDirty)updateCareerPathStatus("مسیرهای انتخابی در پروفایل ذخیره شدند.");
});

$("newFaceButton")?.addEventListener("click",async()=>{
 if(!currentProfile)return;
 const next=Math.min(1000000000,Number(currentProfile.preferences?.faceSeed??1)+1);
 currentProfile={...currentProfile,preferences:{...(currentProfile.preferences||{}),faceSeed:next}};
 markDirty();updateAvatar(readForm());
 status("profileStatus","چهرهٔ تازه در حال ساخته‌شدن است؛ برای ذخیرهٔ آن صبر کنید…");
 await saveProfile();
});

$("copyProfileLink")?.addEventListener("click",async()=>{
 const url=$("copyProfileLink").dataset.url;if(!url)return;
 try{await navigator.clipboard.writeText(url);status("shareStatus","پیوند پروفایل عمومی کپی شد.");}
 catch{status("shareStatus","کپی خودکار در این مرورگر در دسترس نیست؛ پیوند را از دکمهٔ مشاهدهٔ پروفایل باز کنید.",true);}
});

$("savePrivacy").addEventListener("click",saveProfile);
document.querySelectorAll("[data-open-tab]").forEach(button=>button.addEventListener("click",()=>{const target=button.dataset.openTab;const nav=document.querySelector(`.navitem[data-tab="${target}"]`);if(nav)nav.click();}));
document.querySelectorAll(".navitem").forEach(button=>button.addEventListener("click",()=>{
 document.querySelectorAll(".navitem").forEach(x=>x.classList.toggle("active",x===button));
 document.querySelectorAll(".section").forEach(x=>x.classList.toggle("active",x.id==="tab-"+button.dataset.tab));
}));
function readConsent(){
 const match=document.cookie.split("; ").find(x=>x.startsWith("suraya_privacy="));
 if(!match)return {analytics:false,personalization:false,updatedAt:null};
 try{return JSON.parse(decodeURIComponent(match.slice("suraya_privacy=".length)));}catch{return {analytics:false,personalization:false};}
}
function saveConsent(analytics,personalization){
 const value={essential:true,analytics:Boolean(analytics),personalization:Boolean(personalization),updatedAt:new Date().toISOString()};
 document.cookie="suraya_privacy="+encodeURIComponent(JSON.stringify(value))+"; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
 $("analyticsConsent").checked=value.analytics;$("personalizationConsent").checked=value.personalization;
 status("consentStatus","انتخاب حریم خصوصی ذخیره شد؛ هر زمان قابل تغییر است.");
}
const consent=readConsent();$("analyticsConsent").checked=consent.analytics;$("personalizationConsent").checked=consent.personalization;
$("saveConsent").addEventListener("click",()=>saveConsent($("analyticsConsent").checked,$("personalizationConsent").checked));
$("rejectOptional").addEventListener("click",()=>saveConsent(false,false));

const loadoutFields=["avatarStyle","bodyStyle","hairStyle","hairColor","outfitStyle","outfitColor","accentColor","companionStyle","bannerStyle","characterGender","characterAgeYears","characterEyeColor","characterSkinTint","characterFacialHair","characterAccessory"];
const loadoutStorageKey="suraya-profile-loadouts-v1";
function readLoadouts(){try{const value=JSON.parse(localStorage.getItem(loadoutStorageKey)||"[]");return Array.isArray(value)?value:[]}catch{return[]}}
function refreshLoadoutSlots(){const saved=readLoadouts();for(let i=0;i<4;i++){const slot=saved[i],meta=$("loadoutMeta"+i);if(meta)meta.textContent=slot?((slot.name||"چیدمان بدون نام")+" · "+new Date(slot.updatedAt).toLocaleDateString("fa-IR")):"خالی · هنوز ذخیره نشده";}}
function captureLoadout(){const appearance={};for(const id of loadoutFields){const field=$(id);if(field)appearance[id]=field.value}appearance.characterFaceModifiers=readCharacterFaceModifiers();return{name:$("loadoutName")?.value.trim()||"چیدمان "+new Date().toLocaleDateString("fa-IR"),appearance,updatedAt:new Date().toISOString()}}
function applyLoadout(slot){if(!slot?.appearance)return;for(const [id,value] of Object.entries(slot.appearance)){if(id==="characterFaceModifiers"){setCharacterFaceModifiers(value);continue;}const field=$(id);if(field&&loadoutFields.includes(id)){field.value=value;}}syncCharacterAppearanceFields();profileDirty=true;updateAvatar(readForm());status("loadoutStatus","چیدمان «"+slot.name+"» اعمال شد؛ برای ثبت در پروفایل اصلی، ذخیرهٔ تغییرات را هم بزنید.");}
document.querySelectorAll("[data-loadout-save]").forEach(button=>button.addEventListener("click",()=>{const index=Number(button.dataset.loadoutSave),saved=readLoadouts();saved[index]=captureLoadout();try{localStorage.setItem(loadoutStorageKey,JSON.stringify(saved));refreshLoadoutSlots();status("loadoutStatus","چیدمان در همین دستگاه ذخیره شد.");}catch{status("loadoutStatus","ذخیره‌سازی محلی در این مرورگر در دسترس نیست.",true)}}));
document.querySelectorAll("[data-loadout-apply]").forEach(button=>button.addEventListener("click",()=>{const slot=readLoadouts()[Number(button.dataset.loadoutApply)];if(!slot){status("loadoutStatus","این اسلات هنوز خالی است؛ ابتدا یک چیدمان ذخیره کن.",true);return} $("loadoutName").value=slot.name||"";applyLoadout(slot)}));
refreshLoadoutSlots();
window.__surayaProfileReady=true;
initAvatar();
if(sessionToken){loadProfile().catch(error=>{sessionToken=null;sessionStorage.removeItem("surayaGameSessionToken");$("loginGate").style.display="grid";status("loginStatus","نشست قبلی معتبر نیست؛ دوباره وارد شوید. "+error.message,true);});}
else{$("loginGate").style.display="grid";}
window.addEventListener("beforeunload",event=>{if(profileDirty){event.preventDefault();event.returnValue="";}});
