import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../public/world/profile.html", import.meta.url), "utf8");
const client = await readFile(new URL("../public/world/profile.js", import.meta.url), "utf8");
const schema = await readFile(new URL("../world/character-profile.js", import.meta.url), "utf8");

test("profile exposes six explicit citizen career pathways", () => {
  for (const id of ["city-systems","engineering","energy-industry","agriculture","digital-tech","trade-services"]) {
    assert.match(html, new RegExp('data-career-interest="' + id + '"'));
  }
  assert.match(html, /data-tab="pathways"/);
  assert.match(html, /id="saveCareerPaths"/);
});

test("citizen can select at most three pathways and persist them as profile preferences", () => {
  assert.match(client, /careerInterests:\[\.\.\.document\.querySelectorAll/);
  assert.match(client, /selected\.length>3/);
  assert.match(client, /\$\("saveCareerPaths"\)/);
  assert.match(client, /interests\.has\(input\.dataset\.careerInterest\)/);
});

test("server validates career pathway IDs, uniqueness and maximum count", () => {
  assert.match(schema, /"careerInterests"/);
  assert.match(schema, /v\.length > 3/);
  assert.match(schema, /new Set\(v\)\.size !== v\.length/);
  for (const id of ["city-systems","engineering","energy-industry","agriculture","digital-tech","trade-services"]) {
    assert.ok(schema.includes('"'+id+'"'));
  }
});

test("career preferences are not included in public profile data", () => {
  const publicStart = html.indexOf('id="tab-social"');
  assert.ok(publicStart > 0);
  assert.match(client, /preferences:\{faceSeed:Number\(prefs\.faceSeed\?\?1\)\}/);
});
