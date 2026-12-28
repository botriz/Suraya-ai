const $=id=>document.getElementById(id);
function setupCitizenNavigation(){
 const topbar=document.querySelector(".topbar"),sidebar=document.querySelector(".sidebar");
 if(!topbar||!sidebar||document.getElementById("citizenNavToggle"))return;
 sidebar.id="citizenSidebar";
 const toggle=document.createElement("button");
 toggle.type="button";toggle.id="citizenNavToggle";toggle.className="citizen-nav-toggle";
 toggle.textContent="☰";toggle.setAttribute("aria-label","بازکردن منوی حساب شهروند");toggle.setAttribute("aria-controls","citizenSidebar");toggle.setAttribute("aria-expanded","false");
 const links=topbar.querySelector(".toplinks");
 topbar.insertBefore(toggle,links||null);
 const overlay=document.createElement("button");
 overlay.type="button";overlay.id="citizenNavOverlay";overlay.className="citizen-nav-overlay";overlay.setAttribute("aria-label","بستن منوی حساب");overlay.hidden=true;
 document.body.append(overlay);
 const mobile=()=>matchMedia("(max-width: 850px)").matches;
 function close(){sidebar.classList.remove("open");overlay.hidden=true;toggle.setAttribute("aria-expanded","false");}
 function open(){if(!mobile())return;sidebar.classList.add("open");overlay.hidden=false;toggle.setAttribute("aria-expanded","true");}
 toggle.addEventListener("click",()=>sidebar.classList.contains("open")?close():open());
 overlay.addEventListener("click",close);
 sidebar.addEventListener("click",event=>{if(event.target.closest(".navitem"))close();});
 document.addEventListener("click",event=>{if(event.target.closest("[data-open-tab]"))close();});
 document.addEventListener("keydown",event=>{if(event.key==="Escape")close();});
 window.addEventListener("resize",()=>{if(!mobile())close();});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setupCitizenNavigation,{once:true});
else setupCitizenNavigation();
