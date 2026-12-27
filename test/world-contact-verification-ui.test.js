import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../public/world/identity.html", import.meta.url), "utf8");

test("citizen identity page exposes email and Iranian mobile verification controls", () => {
  assert.match(page, /id="account-security"/);
  assert.match(page, /id="contactType"/);
  assert.match(page, /value="email">ایمیل \/ Gmail/);
  assert.match(page, /value="phone"[^>]*>شماره موبایل ایران/);
  assert.match(page, /phoneOption.disabled=!availableContactTypes.has\("phone"\)/);
  assert.match(page, /autocomplete="one-time-code"/);
  assert.match(page, /id="sendContactCode"/);
  assert.match(page, /id="verifyContactCode"/);
});

test("contact verification UI signs the normalized contact with the citizen key", () => {
  assert.match(page, /signedRequest\("contact-bind",payload,password\)/);
  assert.match(page, /api\("\/account\/contact\/request"/);
  assert.match(page, /api\("\/account\/contact\/verify"/);
  assert.match(page, /normalizedContact\(type/);
  assert.match(page, /if\(!vault\?\.citizen\)/);
});

test("verification interface never asks for or uploads the private identity key", () => {
  assert.match(page, /publicKey:vault\.publicKey/);
  assert.doesNotMatch(page, /privateKey\s*:/);
});
