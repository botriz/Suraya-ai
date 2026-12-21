import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page=await readFile(new URL("../public/world/tabriz-atlas.html",import.meta.url),"utf8");
const index=await readFile(new URL("../public/world/index.html",import.meta.url),"utf8");
test("satellite atlas uses OSM and ESA remote geospatial layers",()=>{
 for(const token of ["services.terrascope.be/wms/v2","WORLDCOVER_2021_MAP","WORLDCOVER_2021_S2_TCC","openstreetmap.org","ESA WorldCover","Sentinel","ODbL"]) assert.ok(page.includes(token),token);
});
test("atlas uses Tabriz reference coordinates and validates imported points",()=>{
 for(const token of ["38.0739,46.2979","a<37.95||a>38.18","o<46.15||o>46.48","/api/world/v1/entities?limit=250"]) assert.ok(page.includes(token),token);
});
test("atlas documents dataset dates and terrain resolution limits",()=>{
 assert.ok(page.includes("۲۰۲۱"));
 assert.ok(page.includes("Copernicus DEM GLO"));
 assert.ok(page.includes("۳۰ متر برای جزئیات ساختمان کافی نیست"));
});
test("portal links to satellite atlas",()=>assert.ok(index.includes("tabriz-atlas.html")));
