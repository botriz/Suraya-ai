import * as THREE from "three";
import {createAraCharacter} from "./character-builder.js";
import {GLTFLoader} from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";
const $=id=>document.getElementById(id);
const id=new URLSearchParams(location.search).get("id");
async function main(){
 if(!id||!/^[A-Za-z0-9_-]{3,100}$/.test(id))throw Error("شناسهٔ عمومی معتبر نیست.");
 const response=await fetch("/api/world/v1/game/profiles/"+encodeURIComponent(id),{headers:{Accept:"application/json"}});
 const data=await response.json();if(!response.ok||!data.ok)throw Error(data.error||"این پروفایل عمومی نیست یا پیدا نشد.");
 const p=data.profile;
 $("name").textContent=p.display_name||"شهروند ثریا";$("bio").textContent=p.biography||"شهروند جهان ثریا · در حال ساخت مسیر خود";
 $("level").textContent="سطح "+(p.level||1);$("role").textContent=p.city_role||"شهروند";$("alias").textContent="شناسه "+p.public_id;
 $("statLevel").textContent=p.level??"—";$("missions").textContent=p.completed_missions??"نمایش داده نشده";$("builds").textContent="—";
 if(p.showcase){const labels={scenario:{exploration:"اکتشاف و ماجراجویی",story:"داستان و انتخاب‌های روایی",cooperative:"همکاری و تیم‌سازی",creation:"ساخت‌وساز و توسعهٔ شهر",competition:"رقابت و چالش مهارتی",survival:"بقا و مدیریت منابع"},role:{scout:"پیشاهنگ و کاوشگر",builder:"سازنده و مهندس",strategist:"طراح راهبرد",support:"پشتیبان گروه",trader:"بازرگان و مذاکره‌کننده",solo:"بازی مستقل"},style:{balanced:"متعادل",creative:"خلاق و سازنده",social:"اجتماعی و گروهی",tactical:"راهبردی و تاکتیکی",explorer:"اکتشاف‌محور"}};
  $("showcaseMotto").textContent=p.showcase.motto||"سبک و مسیر منتخب این شهروند";
  $("showcaseScenario").textContent=labels.scenario[p.showcase.featuredScenario]||"سناریوی منتخب";
  $("showcaseRole").textContent=labels.role[p.showcase.preferredTeamRole]||"نقش گروهی";
  $("showcaseStyle").textContent=labels.style[p.showcase.playstyle]||"سبک بازی";
  $("showcase").hidden=false;
 }
 $("error").hidden=true;$("content").hidden=false;
 const canvas=$("avatar"),scene=new THREE.Scene();scene.background=new THREE.Color(0x142b40);
 const camera=new THREE.PerspectiveCamera(32,1,.1,50);camera.position.set(0,2.4,6.8);camera.lookAt(0,1.2,0);
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:"low-power"});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.2));renderer.outputColorSpace=THREE.SRGBColorSpace;
 scene.add(new THREE.HemisphereLight(0xc9f4ff,0x263044,2.2));const key=new THREE.DirectionalLight(0xffe6c6,3);key.position.set(-3,6,5);scene.add(key);
 const floor=new THREE.Mesh(new THREE.CylinderGeometry(1.35,1.5,.12,48),new THREE.MeshStandardMaterial({color:0x243b51,roughness:.5}));floor.position.y=-.02;scene.add(floor);
 const resize=()=>{const w=canvas.clientWidth||240,h=canvas.clientHeight||280;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};new ResizeObserver(resize).observe(canvas);resize();
 let root=null,mixer=null,character=null;try{
  try{character=await createAraCharacter(p,{detail:"low",animations:["idle"]});root=character.scene;}
  catch(error){console.warn("Public profile parametric avatar fallback:",error);const gltf=await new GLTFLoader().loadAsync("/world/assets/characters/suraya-human.glb");root=gltf.scene;character={animations:gltf.animations||[]};}
  const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());const scale=2.12/Math.max(size.y,.001);root.scale.setScalar(scale);root.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);scene.add(root);
  if(character.animations?.length){mixer=new THREE.AnimationMixer(root);const clip=character.animations.find(x=>/idle/i.test(x.name))||character.animations[0];mixer.clipAction(clip).play();}
 }catch(error){$("message").textContent="مدل سه‌بعدی در این دستگاه بارگذاری نشد؛ اطلاعات عمومی قابل مشاهده است.";}
 const clock=new THREE.Clock();function frame(){requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),.05);if(root)root.rotation.y=Math.sin(clock.elapsedTime*.25)*.16;if(mixer)mixer.update(dt);character?.update?.(dt);renderer.render(scene,camera);}frame();
}
main().catch(error=>{$("message").textContent=error.message;});
