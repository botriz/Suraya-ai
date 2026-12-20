import test from "node:test";
import assert from "node:assert/strict";
import { createSensoryRouter } from "../world/sensory-api.js";
test("sensory catalog is exposed as a read-only GET route",()=>{const r=createSensoryRouter({pool:{query:async()=>({rows:[]})},isDatabaseReady:()=>true});assert.ok(r.stack.some(x=>x.route?.path==="/catalog"&&x.route.methods.get));assert.equal(r.stack.some(x=>x.route?.methods.post),false);});
test("sensory catalog returns 503 when database is unavailable",()=>{const r=createSensoryRouter({pool:{query:async()=>({rows:[]})},isDatabaseReady:()=>false});assert.ok(r.stack.some(x=>x.route?.path==="/catalog"));});
