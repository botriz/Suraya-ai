import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const root = new URL("../public/world/", import.meta.url);
const read = name => readFile(new URL(name, root), "utf8");

test("world portal uses the shared expandable corner navigation", async () => {
  const html = await read("index.html");
  assert.match(html, /portal-drawers\.css/);
  assert.match(html, /portal-drawers\.js/);
  assert.match(html, /href="\/world\/game\.html"/);
});

test("game hub groups login, homestead, missions and rules into closed folders", async () => {
  const html = await read("game.html");
  const js = await read("portal-drawers.js");
  assert.match(html, /portal-drawers\.css/);
  assert.match(html, /portal-drawers\.js/);
  for (const token of ["ورود شهروند و وضعیت کاراکتر","خانه، سازه‌ها و فضای شخصی","مأموریت‌ها و پیشرفت شهری","قواعد و امنیت جهان"]) {
    assert.ok(js.includes(token), "Missing game entry folder: " + token);
  }
  assert.match(js, /function prepareGameFolders\(/);
});

test("citizen profile tabs are reached through expandable side navigation", async () => {
  const html = await read("profile.html");
  const js = await read("portal-drawers.js");
  assert.match(html, /portal-drawers\.css/);
  assert.match(html, /portal-drawers\.js/);
  for (const tab of ["overview","character","achievements","services","privacy"]) {
    assert.ok(js.includes('tab:"' + tab + '"'), "Missing profile destination: " + tab);
  }
});


test("all world destinations expose the shared drawer without hiding their content", async () => {
  const pages = ["businesses.html","creators.html","developers.html","explorer.html","identity.html","lab.html","observatory.html","participation-admin.html","province.html","sensory-habitat-3d.html","sensory-nature.html","tabriz-3d.html","tabriz-atlas.html","visitors.html"];
  for (const page of pages) {
    const html = await read(page);
    assert.match(html, /portal-drawers\\.css/, "Missing drawer CSS on " + page);
    assert.match(html, /portal-drawers\\.js/, "Missing drawer script on " + page);
  }
  const css = await read("portal-drawers.css");
  assert.doesNotMatch(css, /body\\.world-dock-enabled \\.grid/);
});

test("drawer script is valid JavaScript and provides four corner triggers", async () => {
  const js = await read("portal-drawers.js");
  const checked = spawnSync(process.execPath, ["--check"], { input: js, encoding: "utf8" });
  assert.equal(checked.status, 0, checked.stderr || checked.stdout);
  for (const corner of ['"rt"','"lt"','"rb"','"lb"']) assert.ok(js.includes(corner));
  assert.match(js, /aria-expanded/);
});

test("3D gameplay menu is a right-side drawer with expandable folders", async () => {
  const html = await read("play.html");
  assert.match(html, /align-items:stretch;justify-content:flex-start/);
  assert.match(html, /details class="nav-folder"/);
  assert.match(html, /portal-drawers\.css/);
});
