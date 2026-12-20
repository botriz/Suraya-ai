import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../migrations/022_real_time_workshop_tools_business.sql", import.meta.url), "utf8");
const server = await readFile(new URL("../server.js", import.meta.url), "utf8");
const api = await readFile(new URL("../world/world-api.js", import.meta.url), "utf8");
const page = await readFile(new URL("../public/world/province.html", import.meta.url), "utf8");
const manifest = await readFile(new URL("../public/world/manifest.json", import.meta.url), "utf8");

test("workshop catalog defines seven level-gated tools with real-time durations", () => {
  const values = migration.match(/VALUES([\s\S]*?)ON CONFLICT\(slug\) DO NOTHING/);
  assert.ok(values);
  const rows = [...values[1].matchAll(/\('([a-z0-9-]+)','[^']+','[^']+','[^']+',\s*(\d+),\s*(\d+),/g)];
  assert.equal(rows.length, 7);
  assert.equal(new Set(rows.map(x => x[1])).size, 7);
  for (const row of rows) {
    assert.ok(Number(row[2]) >= 1 && Number(row[2]) <= 100);
    assert.ok(Number(row[3]) >= 60 && Number(row[3]) <= 2592000);
  }
  assert.match(migration,/world_game_crafting_jobs/);
  assert.match(migration,/world_game_inventory/);
  assert.match(migration,/world_game_businesses/);
  assert.match(migration,/paidTimeAcceleration\":false/);
});

test("server startup applies the persistent workshop migration", () => {
  assert.match(server,/022_real_time_workshop_tools_business\.sql/);
  assert.match(migration,/022_real_time_workshop_tools_business/);
});

test("crafting API uses server wall-clock time, session ownership and level gates", () => {
  assert.match(api,/router\.get\("\/game\/workshop"/);
  assert.match(api,/router\.post\("\/game\/workshop\/craft"/);
  assert.match(api,/NOW\(\)\+make_interval\(secs=>\$4::double precision\)/);
  assert.match(api,/settleWorkshopJobs/);
  assert.match(api,/world_game_inventory/);
  assert.match(api,/financialValue:false,paidAcceleration:false/);
});

test("virtual business creation requires a matching crafted tool and does not claim real revenue", () => {
  assert.match(api,/router\.get\("\/game\/businesses"/);
  assert.match(api,/router\.post\("\/game\/businesses"/);
  assert.match(api,/requiredTools/);
  assert.match(api,/realWorldRevenue:false/);
  assert.match(migration,/realWorldRevenue/);
});

test("player hub shows workshop countdowns and virtual business creation", () => {
  assert.match(page,/\["workshop","کارگاه و ابزار"\]/);
  assert.match(page,/\["business","کسب‌وکار"\]/);
  assert.match(page,/\/game\/workshop/);
  assert.match(page,/\/game\/workshop\/craft/);
  assert.match(page,/\/game\/businesses/);
  assert.match(page,/formatCraftTime/);
  assert.match(page,/setInterval\(\(\)=>/);
  assert.match(page,/زمان واقعی و نسبت ۱ به ۱/);
  assert.match(page,/درآمد واقعی ایجاد نمی‌کنند/);
  assert.match(manifest,/"realTimeWorkshopCrafting": true/);
  assert.match(manifest,/"paidTimeAcceleration": false/);
  assert.match(manifest,/"realPayments": false/);
});
