import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script } from "node:vm";

test("identity vault inline JavaScript parses", async () => {
  const html = await readFile(new URL("../public/world/identity.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new Script(scripts[0][1], { filename: "identity.html" }));
});

test("identity page disables contact methods without configured delivery providers", async () => {
  const html = await readFile(new URL("../public/world/identity.html", import.meta.url), "utf8");
  assert.match(html, /\/api\/world\/v1\/account\/contact\/methods/);
  assert.match(html, /availableContactTypes/);
  assert.match(html, /phoneOption\.disabled=!availableContactTypes\.has\("phone"\)/);
  assert.match(html, /پس از اتصال سرویس پیامک/);
});

test("identity page stores encrypted private key and never sends it to the server", async () => {
  const html = await readFile(new URL("../public/world/identity.html", import.meta.url), "utf8");
  assert.match(html, /AES-GCM/);
  assert.match(html, /PBKDF2/);
  assert.match(html, /indexedDB/);
  assert.match(html, /revokeIdentity/);
  assert.match(html, /identity\/revoke/);
  assert.match(html, /exportKey\("pkcs8"/);
  assert.match(html, /publicKey:vault\.publicKey/);
  assert.doesNotMatch(html, /privateKey\s*:\s*privateKey/);
});
