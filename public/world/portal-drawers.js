(()=>{"use strict";
const groups=[
{id:"world",title:"درگاه و شناخت جهان",icon:"🌐",items:[
{title:"صفحه اصلی جهان",desc:"بازگشت به مرکز جهان ثریا",href:"/world/"},
{title:"راهنمای ورود و آشنایی",desc:"شناخت قوانین و مسیر مشارکت",href:"/world/visitors.html"},
{title:"کاوشگر جهان زنده",desc:"دیدن نقشه و نقاط مهم",href:"/world/explorer.html"},
{title:"اطلس ماهواره‌ای تبریز",desc:"لایه‌های جغرافیایی و ماهواره‌ای",href:"/world/tabriz-atlas.html"},
{title:"رصدخانه جهان",desc:"زمان، وضعیت و داده‌های جهان",href:"/world/observatory.html"}]},
{id:"city",title:"شهر، زندگی و بازی",icon:"🏙️",items:[
{title:"ورود به شهر سه‌بعدی",desc:"حرکت آزاد و تعامل در شهر",href:"/world/play.html"},
{title:"زندگی و مأموریت‌ها",desc:"پیشرفت، مهارت و فعالیت‌های شهری",href:"/world/game.html"},
{title:"بازسازی سه‌بعدی تبریز",desc:"نقشه سه‌بعدی مبتنی بر داده‌های مکانی",href:"/world/tabriz-3d.html"},
{title:"سفر و زندگی استانی",desc:"کاوش شهرها و مراکز منطقه‌ای",href:"/world/province.html"},
{title:"طبیعت حسی",desc:"زیست‌بوم‌ها و آزمایشگاه حسی",href:"/world/sensory-nature.html"}]},
{id:"citizen",title:"شهروند و پروفایل",icon:"♙",items:[
{title:"نمای کلی پروفایل",desc:"خلاصه هویت و مسیر پیشرفت",tab:"overview"},
{title:"شخصیت و ظاهر",desc:"ویرایش کاراکتر و پوشش",tab:"character"},
{title:"افتخارات و مسیر رشد",desc:"دستاوردها و مهارت‌ها",tab:"achievements"},
{title:"خدمات و امکانات",desc:"ورود به امکانات جهان",tab:"services"},
{title:"تنظیمات و حریم خصوصی",desc:"کنترل نمایش و رضایت کوکی",tab:"privacy"},
{title:"ساخت یا بازیابی هویت",desc:"مدیریت خزانه هویت روی دستگاه",href:"/world/identity.html"},
{title:"پروفایل شهروند",desc:"ورود به استودیوی پروفایل",href:"/world/profile.html"}]},
{id:"create",title:"ساخت، کسب‌وکار و پژوهش",icon:"🧩",items:[
{title:"کارگاه سازندگان",desc:"ساخت مکان، روایت و تجربه",href:"/world/creators.html"},
{title:"مرکز کسب‌وکارها",desc:"حضور خدمات و سازمان‌ها",href:"/world/businesses.html"},
{title:"ابزار توسعه‌دهندگان",desc:"API، استانداردها و مستندات",href:"/world/developers.html"},
{title:"آزمایشگاه شهر",desc:"آزمایش سناریوهای شبیه‌سازی",href:"/world/lab.html"},
{title:"پژوهشگاه طبیعت حسی",desc:"داده و استانداردهای SSP",href:"/world/sensory-nature.html"}]},
{id:"game-tools",title:"ابزارهای داخل بازی",icon:"🎮",items:[
{title:"مأموریت‌ها",desc:"فهرست مأموریت‌های قابل انجام",action:"questsBtn",fallback:"/world/game.html#missions"},
{title:"گفت‌وگوی شهر",desc:"گفت‌وگوی آنلاین شهروندان",action:"chatBtn",fallback:"/world/play.html"},
{title:"نقشه کوچک",desc:"نمای سریع موقعیت",action:"mapBtn",fallback:"/world/explorer.html"},
{title:"شهروندان",desc:"حضور شهروندان و عامل‌های مجازی",action:"residentBtn",fallback:"/world/visitors.html"},
{title:"وضعیت آنلاین",desc:"اتصال و حضور آنلاین",action:"onlineBtn",fallback:"/world/play.html"},
{title:"تنظیمات بازی",desc:"گزینه‌ها و کنترل‌های بازی",action:"menuBtn",fallback:"/world/profile.html"}]}
];
const gameTools=groups.find(g=>g.id==="game-tools");groups.find(g=>g.id==="city").items.push(...gameTools.items);groups.splice(groups.indexOf(gameTools),1);
const corners=[{id:"world",label:"جهان",icon:"🌐",corner:"rt"},{id:"city",label:"شهر",icon:"🏙️",corner:"lt"},{id:"citizen",label:"پروفایل",icon:"♙",corner:"rb"},{id:"create",label:"امکانات",icon:"✧",corner:"lb"}];
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
function openTab(tab){const b=document.querySelector('.navitem[data-tab="'+tab+'"]');if(b){b.click();const target=document.getElementById("tab-"+tab);target?.scrollIntoView({behavior:"smooth",block:"start"});return true}return false}
function prepareGameFolders(){
if(!location.pathname.endsWith("/game.html"))return;
const main=document.querySelector("main.wrap");if(!main||main.querySelector(".world-entry-folders"))return;
const login=main.querySelector(":scope > .grid");if(!login)return;
const panels=[...main.querySelectorAll(":scope > section.panel")];
const home=panels.find(x=>x.querySelector("#homesteadStatus"));
const missions=panels.find(x=>x.querySelector("#missions"));
const rules=panels.find(x=>x.querySelector("h2")?.textContent.includes("قواعد شفاف"));
const claim=panels.find(x=>x.id==="claimPanel");
const folder=el("section","world-entry-folders");
const add=(label,node,open=false)=>{if(!node)return;const d=el("details","");if(open)d.open=true;const s=el("summary","",label),body=el("div","");body.append(node);d.append(s,body);folder.append(d)};
add("ورود شهروند و وضعیت کاراکتر",login);add("خانه، سازه‌ها و فضای شخصی",home);add("مأموریت‌ها و پیشرفت شهری",missions,location.hash==="#missions");add("قواعد و امنیت جهان",rules);
main.insertBefore(folder,claim||null);
}
function init(){
if(location.pathname.endsWith("/play.html"))return;
if(document.querySelector(".world-dock"))return;
prepareGameFolders();
const path=location.pathname;
if(path==="/world/"||path.endsWith("/index.html"))document.body.classList.add("world-portal-page");
if(path.endsWith("/game.html"))document.body.classList.add("world-game-page");
if(path.endsWith("/profile.html"))document.body.classList.add("world-profile-page");
document.body.classList.add("world-dock-enabled");
const dock=el("div","world-dock");dock.setAttribute("aria-label","ناوبری کشویی جهان ثریا");
const overlay=el("div","world-dock-overlay");overlay.setAttribute("aria-hidden","true");
const panel=el("aside","world-dock-panel");panel.dataset.side="right";
const head=el("div","world-dock-head"),heading=el("div","");
const title=el("strong","","مسیرهای جهان ثریا"),sub=el("small","","ابتدا موضوع اصلی را انتخاب کنید؛ سپس مقصد را باز کنید.");
heading.append(title,sub);const close=el("button","world-dock-close","بستن");close.type="button";head.append(heading,close);panel.append(head);
const groupNodes=new Map();
for(const g of groups){
 const wrap=el("section","world-dock-group");wrap.dataset.group=g.id;
 const toggle=el("button","");toggle.type="button";toggle.setAttribute("aria-expanded","false");
 const left=el("span","");left.append(el("span","wd-icon",g.icon),el("span","",g.title));
 const chev=el("span","world-dock-chevron","⌄");toggle.append(left,chev);
 const items=el("div","world-dock-items");
 for(const item of g.items){
  let link;
  if(item.href){link=el("a","world-dock-item");link.href=item.href}
  else{link=el("button","world-dock-item");link.type="button"}
  const copy=el("span","");copy.append(el("span","",item.title),el("small","",item.desc));
  const enter=el("span","world-dock-enter","ورود ←");link.append(copy,enter);
  if(item.tab)link.addEventListener("click",e=>{e.preventDefault();if(openTab(item.tab))closePanel();else location.href="/world/profile.html"});
  if(item.action)link.addEventListener("click",()=>{const target=document.getElementById(item.action);if(target){closePanel();target.click()}else{closePanel();if(item.fallback)location.href=item.fallback;}});
  items.append(link);
 }
 toggle.addEventListener("click",()=>{const expanded=!wrap.classList.contains("expanded");groupNodes.forEach((v,k)=>{const on=k===g.id&&expanded;v.wrap.classList.toggle("expanded",on);v.toggle.setAttribute("aria-expanded",String(on))})});
 wrap.append(toggle,items);panel.append(wrap);groupNodes.set(g.id,{wrap,toggle});
}
const foot=el("div","world-dock-foot","ناوبری جهان ثریا · هر بخش مستقل است. انتخاب مقصد شما را به صفحه یا ابزار مربوط منتقل می‌کند.");panel.append(foot);
overlay.append(panel);dock.append(overlay);
function closePanel(){overlay.classList.remove("open");overlay.setAttribute("aria-hidden","true");triggers.forEach(t=>t.setAttribute("aria-expanded","false"))}
function openPanel(id){overlay.classList.add("open");overlay.setAttribute("aria-hidden","false");triggers.forEach(t=>t.setAttribute("aria-expanded",String(t.dataset.group===id)));groupNodes.forEach((v,k)=>{const on=k===id;v.wrap.classList.toggle("expanded",on);v.toggle.setAttribute("aria-expanded",String(on))})}
const triggers=[];
for(const c of corners){const b=el("button","world-dock-trigger");b.type="button";b.dataset.corner=c.corner;b.dataset.group=c.id;b.setAttribute("aria-expanded","false");b.append(el("span","wd-icon",c.icon),el("span","",c.label));b.addEventListener("click",()=>openPanel(c.id));dock.append(b);triggers.push(b)}
close.addEventListener("click",closePanel);overlay.addEventListener("click",e=>{if(e.target===overlay)closePanel()});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closePanel()});
document.body.append(dock);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();