# Owner-governed world rules

Suraya rules are editable by the creator/owner only. Citizens, ordinary operators, Shahpar and public clients cannot publish policy changes.

## Owner credential

Configure `SURAYA_OWNER_TOKEN` as a high-entropy secret in the hosting environment. Do not put it in source code, browser JavaScript, the Android app, a URL, a query parameter or a public document. Owner API requests use the `X-Suraya-Owner-Token` header over HTTPS. The owner API is separate from the ordinary operator API.

If this environment variable is unset, owner rule management is closed (401). Rotating the secret requires updating the hosting environment and redeploying. Never reuse the citizen session token or operator token.

## Owner screen

Open `/world/owner-rules.html` after the owner secret has been configured. Enter the owner key to load the six rule domains, edit JSON, save a draft, inspect history and explicitly publish a new version. The key stays in page memory only and is cleared when the page is closed or the owner logs out.

## Workflow

1. Read `GET /api/owner/v1/rules`.
2. Save a draft with `PUT /api/owner/v1/rules/:key/draft`, passing a JSON `definition` object and an explanatory `reason`.
3. Review the draft and publish explicitly with `POST /api/owner/v1/rules/:key/publish`.
4. Inspect the immutable history at `GET /api/owner/v1/rules/:key/history`.

Public game clients can read only published versions from `GET /api/world/v1/rules/active`. Drafts and unpublished reasoning are never exposed there.

## Version and safety guarantees

- Every publication creates a new monotonically increasing version; previous versions are retained.
- A database trigger rejects updates and deletes to published versions.
- Draft changes do not affect live gameplay until the owner explicitly publishes them.
- Each change requires a reason and is attributable to the owner credential.
- The owner can revise ordinary simulation policy, career prerequisites, business requirements and service definitions over time.
- The current phase rejects switches that would enable cash-out, real-money operations, token issuance, external wallets, autonomous payments or transfer of real property. These require separate legal, security, accounting and operational systems before activation.
- No AI agent can call the owner API using a citizen session. Shahpar may enforce published rules but cannot edit or publish them.

## Initial rule domains

- `world.progression`
- `world.careers`
- `world.businesses`
- `world.city-services`
- `world.economy`
- `world.safety`

The initial registry creates these domains with version 0 (not yet published). A domain becomes visible to the game only after the owner publishes its first version.
