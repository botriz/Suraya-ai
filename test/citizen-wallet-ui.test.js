import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html=await readFile(new URL("../public/world/profile.html",import.meta.url),"utf8");
const profile=await readFile(new URL("../public/world/profile.js",import.meta.url),"utf8");
const css=await readFile(new URL("../public/world/profile-navigation.css",import.meta.url),"utf8");
const mobile=await readFile(new URL("../scripts/profile-mobile-smoke.mjs",import.meta.url),"utf8");

test("citizen profile includes the ANA wallet as a separate account page",()=>{
 for(const token of ['data-tab="wallet"','id="tab-wallet"','id="walletBalance"','id="walletHistory"','id="walletTransfer"','id="walletRecipient"','id="walletAmount"'])assert.ok(html.includes(token),token);
 assert.match(mobile,/'wallet'/);
 assert.match(css,/.wallet-overview/);
});

test("ANA wallet UI uses authenticated virtual-only endpoints and idempotent transfers",()=>{
 for(const token of ['get("/wallet")','get("/wallet/history?limit=20")','/api/world/v1/wallet/transfer','"Idempotency-Key":crypto.randomUUID()','financialValue','موجودی فعلی صفر است'])assert.ok(profile.includes(token),token);
 assert.match(html,/فاقد ارزش مالی/);
 assert.match(html,/واریز ریالی، برداشت، تبدیل به رمزارز/);
});

test("character gender and age settings are explicitly appearance-only",()=>{
 assert.ok(html.includes('id="characterGender"'));
 assert.ok(html.includes('id="characterAgeYears"'));
 assert.match(html,/جنسیت یا سن واقعی مخاطب را ثبت نمی‌کنند/);
});
