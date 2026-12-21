# Shahpar central governance for Suraya game progression

Version: `shahpar-game-governance-v1` (World Core 0.36.0)

## Responsibility split

- **Shahpar** is the owner-governance and central decision layer for virtual game progression.
- **Suraya** provides the world runtime, citizen identity, missions, character state, persistence and public APIs.
- The configured AI provider is used only as an evaluator for a submitted mission report. It is not granted database, shell, GitHub, payment, wallet, publishing or infrastructure tools.
- The Android Shahpar app remains a separate owner console foundation. Do not embed `SURAYA_OPERATOR_TOKEN` or any server secret in its APK. A future remote owner-console connection must use a dedicated short-lived, scoped authentication flow.

## Automatic mission scoring

On submission, Suraya verifies the citizen's Ed25519 proof, mission eligibility, evidence length and URL syntax. It creates a claim, then sends only the mission description, instructions, submitted text and optional HTTPS URL string to Shahpar's AI evaluator. The URL is not fetched.

The model returns structured signals:
- relevance (0..1)
- evidence quality (0..1)
- originality (0..1)
- confidence (0..1)
- policy-safe and personal-data flags
- short Persian explanation and revision guidance

The deterministic policy engine, not the model's free-form text, decides the result:
`score = 0.45 * relevance + 0.35 * evidenceQuality + 0.20 * originality`

Automatic XP is awarded only when:
- confidence >= 0.78
- relevance >= 0.70
- evidence quality >= 0.65
- composite score >= 0.72
- policySafe is true
- containsPersonalData is false

Award:
`floor(baseXp * (0.55 + 0.45 * score))`, clamped to 1..mission base XP and the existing per-mission database cap (100).

Unsafe content is rejected. Weak or unclear evidence is returned as `needs_revision` with guidance and zero XP. It does not enter a human approval queue. A provider outage leaves the claim pending with zero XP; the retry worker uses bounded exponential backoff and retries automatically.

## Integrity and audit

- Ed25519 identity proof remains mandatory.
- A SHA-256 digest of submitted evidence is stored for traceability.
- Each AI decision is appended to `world_game_ai_review_events`, including engine, model, policy version, confidence, score, outcome and bounded safety signals.
- Character XP, level and skill points update in the same database transaction as the decision event.
- A claim cannot be awarded twice: existing claim uniqueness and row locks remain in force.
- Model output is schema-validated and clamped. It cannot change the policy thresholds or grant more than the activity's base XP.
- User evidence is untrusted input; prompt-injection instructions inside it are ignored.

## Owner controls and hard boundaries

The public `GET /api/world/v1/game/governance` endpoint publishes the active policy and thresholds. Policy changes require owner approval and a reviewed code/database change. The evaluator has no capability to change policy, permissions, model configuration, account state or its own tools.

This feature controls **virtual XP only**. It does not create money, cryptocurrency, transferable assets, real municipal authority, real-world identity verification or access to external services. Financial rewards and token issuance remain disabled. Reputation/contribution scoring outside game XP retains its separate governance policy.

## Operational requirements

- Keep `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` and optional `SHAHPAR_GAME_REVIEW_MODEL` in the deployment secret manager only.
- Never print or commit secret values.
- If the provider is unavailable, no XP is issued; queued reviews retry automatically.
- Monitor provider errors, review latency, rejected/needs-revision rates and unusual XP patterns before expanding rewards.
