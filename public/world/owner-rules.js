let ownerToken="";
let selectedRule=null;
let selectedRuleKey="";
const $=id=>document.getElementById(id);
async function request(path,options={}){
 const response=await fetch("/api/owner/v1"+path,{...options,headers:{"Content-Type":"application/json","X-Suraya-Owner-Token":ownerToken,...options.headers}});
 const data=await response.json().catch(()=>({ok:false,error:"پاسخ سرور قابل خواندن نیست."}));
 if(!response.ok||!data.ok)throw new Error(data.error||"درخواست ناموفق بود.");
 return data;
}
function status(id,message,error=false){$(id).textContent=message;$(id).classList.toggle("danger",error);}
function clearOwner(){ownerToken="";selectedRule=null;selectedRuleKey="";$("ownerKey").value="";$("workspace").hidden=true;$("authPanel").hidden=false;$("definition").value="";$("reason").value="";$("historyView").hidden=true;}
async function connect(){
 const token=$("ownerKey").value.trim();
 if(token.length<24){status("authStatus","کلید مالک معتبر نیست.",true);return;}
 ownerToken=token;
 try{
  const data=await request("/rules");
  $("authPanel").hidden=true;$("workspace").hidden=false;
  renderRules(data.rules||[]);status("authStatus","احراز هویت موفق بود.");
 }catch(error){ownerToken="";status("authStatus",error.message,true);}
}
function renderRules(rules){
 $("ruleList").replaceChildren();
 for(const rule of rules){
  const button=document.createElement("button");button.className="rule";button.type="button";
  button.setAttribute("aria-pressed",String(rule.rule_key===selectedRuleKey));
  const title=document.createElement("strong");title.textContent=rule.title;
  const meta=document.createElement("p");meta.className="muted";meta.textContent=rule.rule_key+" · نسخهٔ "+rule.current_version+(rule.draft_definition?" · پیش‌نویس ذخیره‌شده":"");
  button.append(title,meta);button.addEventListener("click",()=>selectRule(rule));$("ruleList").append(button);
 }
}
function selectRule(rule){
 selectedRule=rule;selectedRuleKey=rule.rule_key;$("editor").hidden=false;$("ruleTitle").textContent=rule.title;
 $("ruleMeta").textContent=rule.description+" · نسخهٔ فعال: "+rule.current_version;
 $("definition").value=JSON.stringify(rule.draft_definition||rule.active_definition||{},null,2);
 $("reason").value=rule.draft_reason||"";$("publish").disabled=!rule.draft_definition;
 $("historyView").hidden=true;status("editStatus","پیش‌نویس تا زمان انتشار، روی بازی اثر ندارد.");
 renderRules([...document.querySelectorAll(".rule")].map(()=>rule));
}
async function refreshRules(){
 const data=await request("/rules");renderRules(data.rules||[]);
 const current=(data.rules||[]).find(x=>x.rule_key===selectedRuleKey);
 if(current){selectedRule=current;$("ruleMeta").textContent=current.description+" · نسخهٔ فعال: "+current.current_version;}
}
async function saveDraft(){
 if(!selectedRule) return;
 let definition;
 try{definition=JSON.parse($("definition").value);}catch{status("editStatus","JSON معتبر نیست؛ ساختار را اصلاح کنید.",true);return;}
 if(!definition||typeof definition!=="object"||Array.isArray(definition)){status("editStatus","قانون باید یک شیء JSON باشد.",true);return;}
 const reason=$("reason").value.trim();if(reason.length<8){status("editStatus","دلیل تغییر باید حداقل ۸ نویسه باشد.",true);return;}
 $("saveDraft").disabled=true;
 try{await request("/rules/"+encodeURIComponent(selectedRuleKey)+"/draft",{method:"PUT",body:JSON.stringify({definition,reason})});status("editStatus","پیش‌نویس ذخیره شد؛ هنوز در جهان اعمال نشده است.");$("publish").disabled=false;await refreshRules();}
 catch(error){status("editStatus",error.message,true);}finally{$("saveDraft").disabled=false;}
}
async function publish(){
 if(!selectedRule||$("publish").disabled)return;
 if(!confirm("نسخهٔ جدید این قانون منتشر شود؟ این تغییر بر نسخهٔ فعال جهان اثر می‌گذارد."))return;
 $("publish").disabled=true;
 try{const data=await request("/rules/"+encodeURIComponent(selectedRuleKey)+"/publish",{method:"POST",body:"{}"});status("editStatus","نسخهٔ "+data.published.version+" با موفقیت منتشر شد.");await refreshRules();$("definition").value=JSON.stringify(data.published.definition,null,2);$("reason").value="";$("publish").disabled=true;}
 catch(error){status("editStatus",error.message,true);$("publish").disabled=false;}
}
async function history(){
 if(!selectedRule)return;
 try{const data=await request("/rules/"+encodeURIComponent(selectedRuleKey)+"/history");$("historyView").textContent=JSON.stringify(data.history,null,2);$("historyView").hidden=false;}
 catch(error){status("editStatus",error.message,true);}
}
$("connect").addEventListener("click",connect);$("ownerKey").addEventListener("keydown",event=>{if(event.key==="Enter")connect();});
$("logout").addEventListener("click",clearOwner);$("saveDraft").addEventListener("click",saveDraft);$("publish").addEventListener("click",publish);$("history").addEventListener("click",history);
window.addEventListener("pagehide",()=>{ownerToken="";});
