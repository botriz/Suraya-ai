import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../public/world/sensory-habitat-3d.html", import.meta.url), "utf8");
const index = await readFile(new URL("../public/world/sensory-nature.html", import.meta.url), "utf8");
test("3D sensory habitat includes all four virtual biomes", () => {
 for (const slug of ["aras","sabalan","urmia","lab"]) assert.match(page,new RegExp(slug));
 assert.match(page,/three\.module\.js/);
});
test("3D sensory habitat has mobile and desktop movement controls", () => {
 assert.match(page,/pointermove/);
 assert.match(page,/ArrowUp/);
 assert.match(page,/touch-action:none/);
});
test("3D discoveries are local synthetic samples and not financial rewards", () => {
 assert.match(page,/هیچ پاداش مالی/);
 assert.match(page,/اندازه‌گیری واقعی نیست/);
 assert.match(page,/یافته‌های نمایشی/);
});
test("sensory research page links to 3D habitat", () => {
 assert.match(index,/sensory-habitat-3d\.html/);
});
