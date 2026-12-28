let ownerToken="";
let recoveryChallengeId="";
let ownerRecoveryTicket="";
const $=id=>document.getElementById(id);
async function callOwner(path){const r=await fetch("/api/owner/v1"+path,{headers:{"X-Suraya-Owner-Token":ownerToken,Accept:"application/json"},cache:"no-store"});const d=await r.json().catch(()=>({ok:false,error:"پاسخ سرور قابل خواندن نیست."}));if(!r.ok||!d.ok)throw Error(d.error||"دسترسی مالک تأیید نشد.");return d;}
async function callOps(path,options={}){const headers={Authorization:"Bearer "+ownerToken,Accept:"application/json",...options.headers};const r=await fetch("/api/operator/v1"+path,{...options,headers,cache:"no-store"});const d=await r.json().catch(()=>({ok:false,error:"پاسخ سرور قابل خواندن نیست."}));if(!r.ok||d.ok===false)throw Error(d.error||"دریافت اطلاعات مدیریتی ناموفق بود.");return d;}
const worldReports={worldStatus:"/status",manifest:"/manifest",regions:"/regions",entities:"/entities",systems:"/systems",scenarios:"/scenarios",agents:"/agents",sources:"/sources",gameGovernance:"/game/governance",gameActivities:"/game/activities",gameStatus:"/game/status",gameResidents:"/game/residents",gameIndustry:"/game/industry",gameBusinesses:"/game/businesses",geography:"/geography",environment:"/environment",metrics:"/metrics",events:"/events",snapshot:"/snapshot"};
async function loadWorldReport(kind){const path=worldReports[kind];if(!path)return;status("worldInspectorStatus","در حال دریافت دادهٔ جهان…");try{const r=await fetch("/api/world/v1"+path,{headers:{Accept:"application/json"},cache:"no-store"});const data=await r.json().catch(()=>({ok:false,error:"پاسخ سرور قابل خواندن نیست."}));if(!r.ok||data.ok===false)throw Error(data.error||"دریافت گزارش ناموفق بود.");$("worldInspectorResult").textContent=JSON.stringify({endpoint:path,readOnly:true,data},null,2);status("worldInspectorStatus","گزارش دریافت شد · "+new Date().toLocaleString("fa-IR"));}catch(e){status("worldInspectorStatus",e.message,true);}}

async function recoveryRequest(path,body){
  const response=await fetch("/api/owner/recovery"+path,{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify(body),cache:"no-store"});
  const data=await response.json().catch(()=>({ok:false,error:"پاسخ سرور قابل خواندن نیست."}));
  if(!response.ok||!data.ok)throw Error(data.error||"عملیات بازیابی ناموفق بود.");
  return data;
}
async function loadOwnerRecoveryMethods(){
  try{
    const response=await fetch("/api/owner/recovery/methods",{headers:{Accept:"application/json"},cache:"no-store"});
    const data=await response.json().catch(()=>({ok:false}));
    if(!response.ok||!data.ok)throw Error("وضعیت کانال‌های بازیابی دریافت نشد.");
    const email=Boolean(data.channels?.email?.available);
    const phone=Boolean(data.channels?.phone?.available);
    const emailOption=$("recoveryChannel").querySelector('option[value="email"]');
    const phoneOption=$("recoveryChannel").querySelector('option[value="phone"]');
    emailOption.disabled=!email;
    phoneOption.disabled=!phone;
    if(!email&&phone)$("recoveryChannel").value="phone";
    else if(email&&!phone)$("recoveryChannel").value="email";
    $("requestRecoveryCode").disabled=!email&&!phone;
    if(email)status("recoveryStatus","بازیابی از طریق ایمیل آماده است؛ کد فقط به نشانی از پیش ثبت‌شده ارسال می‌شود.");
    else if(phone)status("recoveryStatus","بازیابی پیامکی آماده است؛ کد فقط به شماره از پیش ثبت‌شده ارسال می‌شود.");
    else status("recoveryStatus","هیچ کانال بازیابی فعالی تنظیم نشده است؛ تنظیمات ایمیل یا پیامک سرور باید تکمیل شود.",true);
  }catch(error){
    $("requestRecoveryCode").disabled=true;
    status("recoveryStatus",error.message,true);
  }
}

async function requestOwnerRecovery(){
  status("recoveryStatus","در حال ارسال درخواست کد…");
  $("requestRecoveryCode").disabled=true;
  try{
    const data=await recoveryRequest("/request",{channel:$("recoveryChannel").value});
    recoveryChallengeId=data.challengeId;
    $("recoveryCodeRow").hidden=false;
    status("recoveryStatus","درخواست ثبت شد. کد شش‌رقمی را از کانال تأییدشده دریافت کنید؛ اعتبار کد ۱۰ دقیقه است.");
  }catch(error){status("recoveryStatus",error.message,true);}
  finally{$("requestRecoveryCode").disabled=false;}
}
async function verifyOwnerRecovery(){
  status("recoveryStatus","در حال بررسی کد…");
  $("verifyRecoveryCode").disabled=true;
  try{
    const data=await recoveryRequest("/verify",{challengeId:recoveryChallengeId,code:$("recoveryCode").value.trim()});
    ownerRecoveryTicket=data.resetTicket;
    $("recoveryResetRow").hidden=false;
    status("recoveryStatus","کد تأیید شد. اکنون می‌توانید کلید جدید بسازید.");
  }catch(error){status("recoveryStatus",error.message,true);}
  finally{$("verifyRecoveryCode").disabled=false;}
}
async function resetOwnerRecoveryKey(){
  if(!ownerRecoveryTicket){status("recoveryStatus","ابتدا کد بازیابی را تأیید کنید.",true);return;}
  $("resetOwnerKey").disabled=true;
  try{
    const bytes=new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const newKey=Array.from(bytes,value=>value.toString(16).padStart(2,"0")).join("");
    const data=await recoveryRequest("/reset",{resetTicket:ownerRecoveryTicket,newOwnerKey:newKey});
    ownerRecoveryTicket="";
    $("recoveredOwnerKey").value=newKey;
    $("ownerKey").value=newKey;
    $("recoveredKeyRow").hidden=false;
    $("recoveryResetRow").hidden=true;
    $("recoveryCodeRow").hidden=true;
    $("recoveryCode").value="";
    status("recoveryStatus",data.message+" کلید را همین حالا کپی و در جای امن ذخیره کنید؛ بعد از بستن صفحه دوباره نمایش داده نمی‌شود.");
  }catch(error){status("recoveryStatus",error.message,true);}
  finally{$("resetOwnerKey").disabled=false;}
}
function status(id,message,error=false){$(id).textContent=message;$(id).classList.toggle("danger",error);}
function show(value){$("result").textContent=JSON.stringify(value,null,2);}
async function connect(){const token=$("ownerKey").value.trim();if(token.length<24){status("authStatus","کلید مالک معتبر نیست.",true);return;}ownerToken=token;$("connect").disabled=true;try{await callOwner("/rules");$("authPanel").hidden=true;$("workspace").hidden=false;setupAdminLayout();status("authStatus","ورود مالک با موفقیت انجام شد.");await refreshOverview();}catch(e){ownerToken="";status("authStatus",e.message,true);}finally{$("connect").disabled=false;}}
async function refreshOverview(){status("overviewStatus","در حال دریافت وضعیت بخش‌ها…");try{const [health,citizens,orders,game,residents]=await Promise.allSettled([fetch("/api/capabilities",{cache:"no-store"}).then(r=>r.json()),callOps("/world/citizens?limit=100"),callOps("/orders?limit=100"),fetch("/api/world/v1/game/status",{cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||"گزارش بازی در دسترس نیست.");return d;}),fetch("/api/world/v1/game/residents",{cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||"گزارش ساکنان مجازی در دسترس نیست.");return d;})]);if(health.status==="fulfilled"){$("health").textContent=health.value?.ok?"متصل":"نیازمند بررسی";$("worldDb").textContent=health.value?.capabilities?.digitalWorldReadApi?"آماده":"محدود";}else{$("health").textContent="نامشخص";$("worldDb").textContent="نامشخص";}if(citizens.status==="fulfilled")$("citizens").textContent=String(citizens.value.citizens?.length??"—");else $("citizens").textContent="خطا";if(orders.status==="fulfilled")$("orders").textContent=String(orders.value.orders?.length??"—");else $("orders").textContent="خطا";if(game.status==="fulfilled"){const c=game.value.counts||{};$("gameActivities").textContent=String(c.activeActivities??"—");$("gameCharacters").textContent=String(c.characters??"—");$("gamePending").textContent=String(c.pendingClaims??"—");$("gameApproved").textContent=String(c.approvedClaims??"—");$("virtualXp").textContent=Number(c.totalVirtualXp??0).toLocaleString("fa-IR");$("worldPulse").textContent="فعالیت‌های فعال: "+(c.activeActivities??0)+" · کاراکترها: "+(c.characters??0)+" · ارزیابی‌های در انتظار: "+(c.pendingClaims??0)+" · XP صرفاً مجازی: "+Number(c.totalVirtualXp??0).toLocaleString("fa-IR")+" · آخرین دریافت: "+new Date().toLocaleTimeString("fa-IR");}else{for(const id of ["gameActivities","gameCharacters","gamePending","gameApproved","virtualXp"])$(id).textContent="نامشخص";$("worldPulse").textContent="گزارش زندهٔ بازی موقتاً در دسترس نیست؛ سایر بخش‌های مدیریتی مستقل باقی می‌مانند.";}if(residents.status==="fulfilled")$("virtualResidents").textContent=String(residents.value.count??residents.value.residents?.length??"—");else $("virtualResidents").textContent="نامشخص";status("overviewStatus","وضعیت مدیریتی به‌روزرسانی شد. "+new Date().toLocaleString("fa-IR"));}catch(e){status("overviewStatus",e.message,true);}}
async function load(kind){status("dataStatus","در حال دریافت اطلاعات…");try{let data;if(kind==="citizens")data=await callOps("/world/citizens?limit=100");else if(kind==="orders")data=await callOps("/orders?limit=100");else if(kind==="contributions")data=await callOps("/world/contributions?limit=100");else if(kind==="audit")data=await callOps("/world/participation/audit/verify");else if(kind==="gameClaims")data=await callOps("/world/game/claims?status=pending&limit=100");else if(kind==="reputationPolicy")data=await callOps("/world/reputation/policy");else if(kind==="rules")data=await callOwner("/rules");else if(kind==="capabilities"){const r=await fetch("/api/capabilities",{cache:"no-store"});data=await r.json();if(!r.ok)throw Error("دریافت قابلیت‌ها ناموفق بود.");}show(data);status("dataStatus","گزارش دریافت شد.");}catch(e){status("dataStatus",e.message,true);}}
async function saveCitizenStatus(){const id=$("citizenId").value.trim();const next=$("citizenStatus").value;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)){status("citizenStatusMessage","شناسه UUID معتبر وارد کنید.",true);return;}if(next==="suspended"&&!confirm("حساب این شهروند تعلیق شود؟ رویداد آن ثبت خواهد شد."))return;try{const data=await callOps("/world/citizens/"+encodeURIComponent(id)+"/status",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:next})});status("citizenStatusMessage","وضعیت شهروند ثبت شد: "+data.citizen.account_status+" · رویداد ممیزی "+data.audit.eventId);}catch(e){status("citizenStatusMessage",e.message,true);}}
async function reviewContribution(){const id=$("contributionId").value.trim();const decision=$("contributionDecision").value;const points=Number($("reputationPoints").value);const impactScore=Number($("impactScore").value);const qualityScore=Number($("qualityScore").value);const reviewerNote=$("reviewerNote").value.trim();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)){status("contributionStatusMessage","شناسه UUID مشارکت معتبر نیست.",true);return;}if(decision!=="verified"&&points!==0){status("contributionStatusMessage","برای رد یا نیازمند اصلاح، امتیاز باید صفر باشد.",true);return;}if(decision==="verified"&&(!Number.isInteger(impactScore)||impactScore<1||impactScore>5||!Number.isInteger(qualityScore)||qualityScore<1||qualityScore>5)){status("contributionStatusMessage","کیفیت و اثرگذاری باید بین ۱ تا ۵ باشند.",true);return;}if(!confirm("نتیجهٔ بازبینی مشارکت ثبت شود؟"))return;try{const data=await callOps("/world/contributions/"+encodeURIComponent(id)+"/review",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:decision,reputationPoints:points,impactScore,qualityScore,reviewerNote,publicVisibility:$("publicVisibility").checked})});status("contributionStatusMessage","بازبینی ثبت شد: "+data.contribution.review_status+" · رویداد "+data.audit.eventId);}catch(e){status("contributionStatusMessage",e.message,true);}}
async function updateOrder(){const id=$("orderId").value.trim().toUpperCase();if(!/^SUR-[A-F0-9]{10}$/.test(id)){status("orderStatusMessage","کد سفارش معتبر نیست.",true);return;}const body={status:$("orderStatus").value,operatorNote:$("operatorNote").value.trim(),deliveryNote:$("deliveryNote").value.trim(),deliveryUrl:$("deliveryUrl").value.trim()||null,quotedAmount:$("quotedAmount").value===""?null:Number($("quotedAmount").value),quotedCurrency:$("quotedCurrency").value||null};if(body.status==="delivered"&&!body.deliveryNote&&!body.deliveryUrl){status("orderStatusMessage","برای تحویل، توضیح یا پیوند فایل لازم است.",true);return;}if(!confirm("وضعیت و اطلاعات سفارش به‌روزرسانی شود؟"))return;try{const data=await callOps("/orders/"+encodeURIComponent(id),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});status("orderStatusMessage","سفارش به‌روزرسانی شد: "+data.order.status);}catch(e){status("orderStatusMessage",e.message,true);}}
$("saveCitizenStatus").addEventListener("click",saveCitizenStatus);$("reviewContribution").addEventListener("click",reviewContribution);$("updateOrder").addEventListener("click",updateOrder);
$("showRecovery").addEventListener("click",()=>{$("ownerRecovery").hidden=!$("ownerRecovery").hidden;});
loadOwnerRecoveryMethods();
$("requestRecoveryCode").addEventListener("click",requestOwnerRecovery);
$("verifyRecoveryCode").addEventListener("click",verifyOwnerRecovery);
$("resetOwnerKey").addEventListener("click",resetOwnerRecoveryKey);
$("copyRecoveredOwnerKey").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("recoveredOwnerKey").value);status("recoveryStatus","کلید جدید کپی شد.");}catch{status("recoveryStatus","کپی خودکار ممکن نیست؛ کلید را به‌صورت دستی انتخاب و کپی کنید.",true);}});
$("connect").addEventListener("click",connect);$("ownerKey").addEventListener("keydown",e=>{if(e.key==="Enter")connect();});$("refresh").addEventListener("click",refreshOverview);
setInterval(()=>{if(ownerToken&&!document.hidden)refreshOverview();},60000);$("logout").addEventListener("click",()=>{ownerToken="";$("ownerKey").value="";$("workspace").hidden=true;$("authPanel").hidden=false;$("result").textContent="برای مشاهدهٔ گزارش، یکی از بخش‌ها را انتخاب کنید.";status("authStatus","از حساب مالک خارج شدید.");});document.querySelectorAll("[data-load]").forEach(b=>b.addEventListener("click",()=>load(b.dataset.load)));document.querySelectorAll("[data-world-load]").forEach(b=>b.addEventListener("click",()=>loadWorldReport(b.dataset.worldLoad)));window.addEventListener("pagehide",()=>{ownerToken="";});

function setupAdminLayout(){
 if(document.getElementById("oaTopbar"))return;
 const workspace=$("workspace");
 const direct=[...workspace.children].filter(el=>el.classList.contains("panel"));
 const [overview,modules,inspector,operations,boundaries]=direct;
 const top=document.createElement("header");top.className="oa-topbar";top.id="oaTopbar";
 top.innerHTML='<button class="oa-iconbtn" id="oaMenu" aria-label="بازکردن منو" aria-controls="oaSidebar" aria-expanded="false">☰</button><div class="oa-brand">ثریا / مرکز مالک</div><div class="oa-crumb" id="oaCrumb">داشبورد</div><div class="oa-profile"><img class="oa-avatar" id="oaAvatar" alt="تصویر مدیر"><span id="oaProfileName">مدیر سامانه</span></div><button class="oa-iconbtn" id="oaThemeQuick" aria-label="تغییر پوسته">◐</button>';
 const layout=document.createElement("div");layout.className="oa-layout";
 const sidebar=document.createElement("aside");sidebar.className="oa-sidebar";sidebar.id="oaSidebar";
 sidebar.setAttribute("aria-label","منوی مدیریت مالک");sidebar.setAttribute("role","navigation");sidebar.innerHTML='<div class="oa-profile" style="padding:8px 7px 14px"><img class="oa-avatar" id="oaSideAvatar" alt="تصویر مدیر"><div><b>حساب مالک</b><div class="muted">مدیریت ثریا</div></div></div><div class="oa-side-label">نمای کلی</div><nav class="oa-nav" id="oaNav"><button data-page="dashboard" class="active">▦　داشبورد</button><button data-page="modules">▤　ماژول‌ها و صفحات</button><button data-page="inspector">⌕　بازرس جهان</button><div class="oa-side-label">مدیریت عملیاتی</div><button data-page="operations">⚙　عملیات و کاربران</button><button data-page="settings">◉　ظاهر و پروفایل</button><button data-page="governance">◇　قوانین و حدود اختیار</button></nav><div class="oa-side-label">حساب</div><button id="oaLogout" class="oa-nav" style="width:100%;background:transparent;color:var(--oa-muted);border-color:transparent;text-align:right">↪　خروج امن</button>';
 const contentHost=document.createElement("div");contentHost.className="oa-content";
 const overlay=document.createElement("div");overlay.className="oa-overlay";overlay.id="oaOverlay";
 workspace.insertBefore(top,workspace.firstChild);workspace.insertBefore(layout,top.nextSibling);layout.append(sidebar,contentHost);workspace.append(overlay);
 function page(id,title,description,node){const section=document.createElement("section");section.className="oa-page";section.dataset.page=id;const head=document.createElement("div");head.className="oa-pagehead";head.innerHTML='<div><h2>'+title+'</h2><p>'+description+'</p></div>';section.append(head);if(node)section.append(node);contentHost.append(section);return section;}
 page("dashboard","داشبورد مدیریتی","نمای کلی وضعیت و دسترسی سریع.",overview);
 page("modules","ماژول‌ها و صفحات","هر حوزه در صفحهٔ مستقل خود باز می‌شود.",modules);
 page("inspector","بازرس سراسری جهان","گزارش‌های خواندنی برای بررسی وضعیت و داده‌های جهان.",inspector);
 const opPage=page("operations","عملیات و کاربران","ابزارهای عملیاتی در زیرصفحه‌های مجزا قرار گرفته‌اند.",null);
 const opTabs=document.createElement("nav");opTabs.className="oa-subnav";opPage.append(opTabs);
 const opPanels=[...operations.querySelectorAll(":scope > .panel")];
 const opTop=operations;const toolsPanel=document.createElement("section");toolsPanel.className="panel";toolsPanel.append(...[...opTop.children].filter(el=>!el.classList.contains("panel")));
 opPanels.unshift(toolsPanel);
 const labels=["فهرست و گزارش‌ها","حساب شهروند","مشارکت‌ها","سفارش‌ها"];
 opPanels.forEach((panel,index)=>{panel.classList.add("oa-subpanel");if(index===0)panel.classList.add("active");const button=document.createElement("button");button.textContent=labels[index]||("بخش "+(index+1));button.classList.toggle("active",index===0);button.addEventListener("click",()=>{opPanels.forEach((p,i)=>{p.classList.toggle("active",i===index);opTabs.children[i].classList.toggle("active",i===index);});});opTabs.append(button);opPage.append(panel);});
 page("governance","قوانین و حدود اختیار","مرزهای امنیتی و مدیریتی سامانه.",boundaries);
 const settings=document.createElement("section");settings.className="oa-page";settings.dataset.page="settings";settings.innerHTML='<div class="oa-pagehead"><div><h2>ظاهر و پروفایل مدیر</h2><p>تنظیمات نمایشی این مرورگر؛ تصویر و پوسته به سرور ارسال نمی‌شوند.</p></div></div><div class="oa-settings"><div class="oa-setting"><h3>تصویر پروفایل</h3><p>یک تصویر از گوشی انتخاب کن تا در نوار بالایی و منوی کناری نمایش داده شود.</p><input id="oaAvatarFile" type="file" accept="image/*"><button id="oaAvatarClear" type="button">حذف تصویر</button></div><div class="oa-setting"><h3>نام نمایشی</h3><p>نامی که در پنل مالک نمایش داده می‌شود.</p><input id="oaNameInput" maxlength="40" placeholder="مدیر سامانه"><button id="oaNameSave" type="button">ذخیره نام</button></div><div class="oa-setting"><h3>پوستهٔ پنل</h3><p>حالت نمایش را انتخاب کن.</p><div class="oa-theme-options"><button data-theme="dark">تیره</button><button data-theme="light">روشن</button><button data-theme="system">پیروی از دستگاه</button></div></div><div class="oa-setting"><h3>رنگ تأکیدی</h3><p>رنگ فعال منوها و کنترل‌ها.</p><input id="oaAccent" type="color" value="#7c5cff"><button id="oaAccentSave" type="button">اعمال رنگ</button></div></div>';
 contentHost.append(settings);
 function activate(id){contentHost.querySelectorAll(".oa-page").forEach(p=>p.classList.toggle("active",p.dataset.page===id));sidebar.querySelectorAll("[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===id));$("oaCrumb").textContent=({dashboard:"داشبورد",modules:"ماژول‌ها",inspector:"بازرس جهان",operations:"عملیات و کاربران",settings:"ظاهر و پروفایل",governance:"قوانین و حدود اختیار"})[id]||id;sidebar.classList.remove("open");overlay.classList.remove("show");$("oaMenu").setAttribute("aria-expanded","false");}
 sidebar.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>activate(b.dataset.page)));
 $("oaMenu").addEventListener("click",()=>{const open=sidebar.classList.toggle("open");overlay.classList.toggle("show",open);$("oaMenu").setAttribute("aria-expanded",String(open));});
 document.addEventListener("keydown",event=>{if(event.key==="Escape"){sidebar.classList.remove("open");overlay.classList.remove("show");$("oaMenu").setAttribute("aria-expanded","false");}});
 overlay.addEventListener("click",()=>{sidebar.classList.remove("open");overlay.classList.remove("show");$("oaMenu").setAttribute("aria-expanded","false");});
 $("oaLogout").addEventListener("click",()=>$("logout").click());
 const preferenceCache={};let preferenceDb=null;
 const storage={
  ready:new Promise(resolve=>{if(!("indexedDB"in window)){resolve();return;}const req=indexedDB.open("suraya-owner-preferences",1);req.onupgradeneeded=()=>req.result.createObjectStore("prefs");req.onsuccess=()=>{preferenceDb=req.result;const tx=preferenceDb.transaction("prefs","readonly"),getAll=tx.objectStore("prefs").getAllKeys();getAll.onsuccess=()=>{let left=getAll.result.length;if(!left){resolve();return;}for(const key of getAll.result){const q=tx.objectStore("prefs").get(key);q.onsuccess=()=>{preferenceCache[key]=q.result;if(!--left)resolve();};q.onerror=()=>{if(!--left)resolve();};}};getAll.onerror=resolve;};req.onerror=resolve;}),
  get(k,d){return Object.prototype.hasOwnProperty.call(preferenceCache,k)?preferenceCache[k]:d;},
  set(k,v){preferenceCache[k]=v;if(preferenceDb){try{preferenceDb.transaction("prefs","readwrite").objectStore("prefs").put(v,k);}catch{}}},
  remove(k){delete preferenceCache[k];if(preferenceDb){try{preferenceDb.transaction("prefs","readwrite").objectStore("prefs").delete(k);}catch{}}}
 };
 function applyTheme(theme){document.body.classList.toggle("oa-light",theme==="light"||(theme==="system"&&matchMedia("(prefers-color-scheme: light)").matches));storage.set("theme",theme);document.querySelectorAll("[data-theme]").forEach(b=>b.classList.toggle("active",b.dataset.theme===theme));}
 applyTheme(storage.get("theme","dark"));
 document.querySelectorAll("[data-theme]").forEach(b=>b.addEventListener("click",()=>applyTheme(b.dataset.theme)));
 $("oaThemeQuick").addEventListener("click",()=>applyTheme(document.body.classList.contains("oa-light")?"dark":"light"));
 const accent=storage.get("accent","#7c5cff");document.documentElement.style.setProperty("--oa-accent",accent);$("oaAccent").value=accent;
 $("oaAccentSave").addEventListener("click",()=>{const v=$("oaAccent").value;document.documentElement.style.setProperty("--oa-accent",v);storage.set("accent",v);});
 function setAvatar(src){["oaAvatar","oaSideAvatar"].forEach(id=>$(id).src=src||"");}
 const savedAvatar=storage.get("avatar","");if(savedAvatar)setAvatar(savedAvatar);
 $("oaAvatarFile").addEventListener("change",()=>{const file=$("oaAvatarFile").files?.[0];if(!file)return;if(!file.type.startsWith("image/")||file.size>2*1024*1024){alert("تصویر باید حداکثر ۲ مگابایت باشد.");$("oaAvatarFile").value="";return;}const reader=new FileReader();reader.onload=()=>{const img=new Image();img.onload=()=>{const canvas=document.createElement("canvas");const scale=Math.min(1,512/Math.max(img.width,img.height));canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);const data=canvas.toDataURL("image/jpeg",.82);storage.set("avatar",data);setAvatar(data);};img.src=reader.result;};reader.readAsDataURL(file);});
 $("oaAvatarClear").addEventListener("click",()=>{storage.remove("avatar");setAvatar("");});
 $("oaNameInput").value=storage.get("name","مدیر سامانه");$("oaProfileName").textContent=$("oaNameInput").value;
 $("oaNameSave").addEventListener("click",()=>{const v=$("oaNameInput").value.trim().slice(0,40)||"مدیر سامانه";storage.set("name",v);$("oaProfileName").textContent=v;});
 storage.ready.then(()=>{applyTheme(storage.get("theme","dark"));const savedAccent=storage.get("accent","#7c5cff");document.documentElement.style.setProperty("--oa-accent",savedAccent);$("oaAccent").value=savedAccent;const avatar=storage.get("avatar","");if(avatar)setAvatar(avatar);const displayName=storage.get("name","مدیر سامانه");$("oaNameInput").value=displayName;$("oaProfileName").textContent=displayName;});

}
