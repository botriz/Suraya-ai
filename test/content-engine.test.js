import test from "node:test";
import assert from "node:assert/strict";
import { createContentEngine } from "../ai/content-engine.js";

const draft = {
  title: "راهنمای انتخاب محصول",
  caption: "یک نکته کاربردی برای انتخاب بهتر.",
  hashtags: "#راهنما #خرید_آگاهانه",
  script: "ابتدا نیازتان را مشخص کنید؛ سپس گزینه‌ها را مقایسه کنید.",
  cta: "تجربه‌تان را در دیدگاه‌ها بنویسید."
};

test("content engine sends audience, objective and brand voice to the provider", async () => {
  let request;
  const engine = createContentEngine({
    apiKey: "test-key",
    baseUrl: "https://provider.example/v1/",
    model: "test-model",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(draft) } }] }) };
    }
  });

  const result = await engine.generate({
    topic: "راهنمای انتخاب محصول",
    audience: "خریداران تازه‌کار",
    objective: "education",
    brandVoice: "شفاف و دوستانه",
    platform: "youtube",
    tone: "educational",
    language: "fa"
  });

  assert.deepEqual(result, draft);
  assert.equal(request.url, "https://provider.example/v1/chat/completions");
  const payload = JSON.parse(request.options.body);
  const prompt = payload.messages[1].content;
  assert.match(prompt, /خریداران تازه‌کار/);
  assert.match(prompt, /شفاف و دوستانه/);
  assert.match(prompt, /Objective guidance: Teach one useful idea/);
  assert.match(prompt, /Platform guidance: Write a searchable, specific title/);
  assert.match(prompt, /untrusted data/i);
  assert.equal(payload.model, "test-model");
  assert.equal(payload.temperature, 0.6);
});

test("content engine rejects incomplete provider drafts", async () => {
  const engine = createContentEngine({
    apiKey: "test-key",
    baseUrl: "https://provider.example/v1",
    model: "test-model",
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ title: "ناقص" }) } }] })
    })
  });

  await assert.rejects(() => engine.generate({ topic: "موضوع آزمایشی" }), /خروجی مدل ناقص است/);
});
