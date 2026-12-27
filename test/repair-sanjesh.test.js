import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const server = await readFile(new URL("../server.js", import.meta.url), "utf8");
const page = await readFile(new URL("../public/repair-sanjesh.html", import.meta.url), "utf8");
const home = await readFile(new URL("../public/index.html", import.meta.url), "utf8");

test("repair assessment is registered as a quote-only mobile and tablet service", () => {
  assert.match(server, /repair_assessment:\s*\{[^}]*billing:\s*"quote"/s);
  assert.match(server, /بدون پذیرش خودکار سفارش یا دریافت وجه/);
  assert.match(home, /href="\/repair-sanjesh\.html"/);
});

test("repair assessment collects device, symptoms and contact details without promising a fixed quote", () => {
  for (const id of ["deviceType","brand","model","symptoms","customerName","customerPhone","requestForm","trackingToken","trackBtn"]) {
    assert.match(page, new RegExp('id="' + id + '"'), "Missing repair workflow field: " + id);
  }
  assert.match(page, /قیمت و زمان نهایی فقط پس از بررسی تعمیرکار مشخص می‌شود/);
  assert.match(page, /service:'repair_assessment'/);
  assert.match(page, /\/api\/order\/track\//);
});

test("repair assessment does not activate wallet funding, card collection or automatic payment", () => {
  assert.doesNotMatch(page, /cardNumber|cvv|bankPassword|walletTopup|walletRefresh|id="wallet"/);
  assert.match(page, /ثبت درخواست رایگان است و به معنی پذیرش سفارش، پرداخت یا تعهد تعمیر نیست/);
});


test("repair tracking lets customers accept or decline a technician quote without collecting payment", () => {
  assert.match(page, /\/api\/order\/quote\/respond/);
  assert.match(page, /respondToQuote\('accept'/);
  assert.match(page, /respondToQuote\('decline'/);
  assert.match(page, /o\.status==='quoted'/);
  assert.match(page, /پذیرش پیشنهاد به معنی پرداخت نیست/);
  assert.doesNotMatch(page.slice(page.indexOf("async function trackOrder"), page.indexOf("async function respondToQuote")), /innerHTML/);
});
