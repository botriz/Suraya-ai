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
async function connect(){const token=$("ownerKey").value.trim();if(token.length<24){status("authStatus","کلید مالک معتبر نیست.",true);return;}ownerToken=token;$("connect").disabled=true;try{await callOwner("/rules");$("authPanel").hidden=true;$("workspace").hidden=false;status("authStatus","ورود مالک با موفقیت انجام شد.");await refreshOverview();}catch(e){ownerToken="";status("authStatus",e.message,true);}finally{$("connect").disabled=false;}}
async function refreshOverview(){status("overviewStatus","در حال دریافت وضعیت بخش‌ها…");try{const [health,citizens,orders]=await Promise.allSettled([fetch("/api/capabilities",{cache:"no-store"}).then(r=>r.json()),callOps("/world/citizens?limit=100"),callOps("/orders?limit=100")]);if(health.status==="fulfilled"){$("health").textContent=health.value?.ok?"متصل":"نیازمند بررسی";$("worldDb").textContent=health.value?.capabilities?.digitalWorldReadApi?"آماده":"محدود";}else{$("health").textContent="نامشخص";$("worldDb").textContent="نامشخص";}if(citizens.status==="fulfilled")$("citizens").textContent=String(citizens.value.citizens?.length??"—");else $("citizens").textContent="خطا";if(orders.status==="fulfilled")$("orders").textContent=String(orders.value.orders?.length??"—");else $("orders").textContent="خطا";status("overviewStatus","وضعیت مدیریتی به‌روزرسانی شد. "+new Date().toLocaleString("fa-IR"));}catch(e){status("overviewStatus",e.message,true);}}
async function load(kind){status("dataStatus","در حال دریافت اطلاعات…");try{let data;if(kind==="citizens")data=await callOps("/world/citizens?limit=100");else if(kind==="orders")data=await callOps("/orders?limit=100");else if(kind==="contributions")data=await callOps("/world/contributions?limit=100");else if(kind==="audit")data=await callOps("/world/participation/audit/verify");else if(kind==="gameClaims")data=await callOps("/world/game/claims?status=pending&limit=100");else if(kind==="reputationPolicy")data=await callOps("/world/reputation/policy");else if(kind==="rules")data=await callOwner("/rules");else if(kind==="capabilities"){const r=await fetch("/api/capabilities",{cache:"no-store"});data=await r.json();if(!r.ok)throw Error("دریافت قابلیت‌ها ناموفق بود.");}show(data);status("dataStatus","گزارش دریافت شد.");}catch(e){status("dataStatus",e.message,true);}}
async function saveCitizenStatus(){const id=$("citizenId").value.trim();const next=$("citizenStatus").value;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)){status("citizenStatusMessage","شناسه UUID معتبر وارد کنید.",true);return;}if(next==="suspended"&&!confirm("حساب این شهروند تعلیق شود؟ رویداد آن ثبت خواهد شد."))return;try{const data=await callOps("/world/citizens/"+encodeURIComponent(id)+"/status",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:next})});status("citizenStatusMessage","وضعیت شهروند ثبت شد: "+data.citizen.account_status+" · رویداد ممیزی "+data.audit.eventId);}catch(e){status("citizenStatusMessage",e.message,true);}}
async function reviewContribution(){const id=$("contributionId").value.trim();const decision=$("contributionDecision").value;const points=Number($("reputationPoints").value);const impactScore=Number($("impactScore").value);const qualityScore=Number($("qualityScore").value);const reviewerNote=$("reviewerNote").value.trim();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)){status("contributionStatusMessage","شناسه UUID مشارکت معتبر نیست.",true);return;}if(decision!=="verified"&&points!==0){status("contributionStatusMessage","برای رد یا نیازمند اصلاح، امتیاز باید صفر باشد.",true);return;}if(decision==="verified"&&(!Number.isInteger(impactScore)||impactScore<1||impactScore>5||!Number.isInteger(qualityScore)||qualityScore<1||qualityScore>5)){status("contributionStatusMessage","کیفیت و اثرگذاری باید بین ۱ تا ۵ باشند.",true);return;}if(!confirm("نتیجهٔ بازبینی مشارکت ثبت شود؟"))return;try{const data=await callOps("/world/contributions/"+encodeURIComponent(id)+"/review",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:decision,reputationPoints:points,impactScore,qualityScore,reviewerNote,publicVisibility:$("publicVisibility").checked})});status("contributionStatusMessage","بازبینی ثبت شد: "+data.contribution.review_status+" · رویداد "+data.audit.eventId);}catch(e){status("contributionStatusMessage",e.message,true);}}
async function updateOrder(){const id=$("orderId").value.trim().toUpperCase();if(!/^SUR-[A-F0-9]{10}$/.test(id)){status("orderStatusMessage","کد سفارش معتبر نیست.",true);return;}const body={status:$("orderStatus").value,operatorNote:$("operatorNote").value.trim(),deliveryNote:$("deliveryNote").value.trim(),deliveryUrl:$("deliveryUrl").value.trim()||null,quotedAmount:$("quotedAmount").value===""?null:Number($("quotedAmount").value),quotedCurrency:$("quotedCurrency").value||null};if(body.status==="delivered"&&!body.deliveryNote&&!body.deliveryUrl){status("orderStatusMessage","برای تحویل، توضیح یا پیوند فایل لازم است.",true);return;}if(!confirm("وضعیت و اطلاعات سفارش به‌روزرسانی شود؟"))return;try{const data=await callOps("/orders/"+encodeURIComponent(id),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});status("orderStatusMessage","سفارش به‌روزرسانی شد: "+data.order.status);}catch(e){status("orderStatusMessage",e.message,true);}}
$("saveCitizenStatus").addEventListener("click",saveCitizenStatus);$("reviewContribution").addEventListener("click",reviewContribution);$("updateOrder").addEventListener("click",updateOrder);
$("showRecovery").addEventListener("click",()=>{$("ownerRecovery").hidden=!$("ownerRecovery").hidden;});
$("requestRecoveryCode").addEventListener("click",requestOwnerRecovery);
$("verifyRecoveryCode").addEventListener("click",verifyOwnerRecovery);
$("resetOwnerKey").addEventListener("click",resetOwnerRecoveryKey);
$("copyRecoveredOwnerKey").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("recoveredOwnerKey").value);status("recoveryStatus","کلید جدید کپی شد.");}catch{status("recoveryStatus","کپی خودکار ممکن نیست؛ کلید را به‌صورت دستی انتخاب و کپی کنید.",true);}});
$("connect").addEventListener("click",connect);$("ownerKey").addEventListener("keydown",e=>{if(e.key==="Enter")connect();});$("refresh").addEventListener("click",refreshOverview);$("logout").addEventListener("click",()=>{ownerToken="";$("ownerKey").value="";$("workspace").hidden=true;$("authPanel").hidden=false;$("result").textContent="برای مشاهدهٔ گزارش، یکی از بخش‌ها را انتخاب کنید.";status("authStatus","از حساب مالک خارج شدید.");});document.querySelectorAll("[data-load]").forEach(b=>b.addEventListener("click",()=>load(b.dataset.load)));document.querySelectorAll("[data-world-load]").forEach(b=>b.addEventListener("click",()=>loadWorldReport(b.dataset.worldLoad)));window.addEventListener("pagehide",()=>{ownerToken="";});
