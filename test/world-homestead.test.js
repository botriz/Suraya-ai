import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const migration = await readFile(new URL("../migrations/017_world_persistent_homesteads.sql", import.meta.url), "utf8");
const api = await readFile(new URL("../world/world-api.js", import.meta.url), "utf8");
const page = await readFile(new URL("../public/world/game.html", import.meta.url), "utf8");
test("homestead migration defines persistent citizen-owned virtual building slots", () => {
 assert.match(migration,/CREATE TABLE IF NOT EXISTS world_game_building_catalog/);
 assert.match(migration,/CREATE TABLE IF NOT EXISTS world_game_homestead_buildings/);
 assert.match(migration,/UNIQUE\(citizen_id,slot_no\)/);
 assert.match(migration,/slot_no BETWEEN 1 AND 5/);
 assert.match(migration,/financialValue.*false/);
 assert.match(migration,/017_world_persistent_homesteads/);
});
test("homestead API requires a game session and enforces level and slot limits", () => {
 assert.match(api,/router\.get\("\/game\/homestead"/);
 assert.match(api,/router\.post\("\/game\/homestead\/place"/);
 assert.match(api,/resolveGameSession\(req\)/);
 assert.match(api,/slotNo<1 \|\| slotNo>5/);
 assert.match(api,/unlock_level/);
 assert.match(api,/appendIdentityAudit\(client,"game\.homestead\.building_placed"/);
});
test("game profile exposes persistent personal building interface", () => {
 assert.match(page,/id="homesteadBuildings"/);
 assert.match(page,/id="buildingCatalog"/);
 assert.match(page,/startGameSession\(\)/);
 assert.match(page,/loadHomestead\(\)/);
 assert.match(page,/Bearer /);
 assert.match(page,/buildingSlot.*addEventListener\("change"/);
});
