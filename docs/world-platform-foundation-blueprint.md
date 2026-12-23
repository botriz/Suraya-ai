# Suraya World Platform Foundation Blueprint

Status: architecture baseline for staged implementation. This document distinguishes shipped foundations from planned systems; it is not a claim that every feature is already live.

## Product model

Suraya is an online persistent-world platform with four linked but separately governed layers:

1. Citizen identity and account security — pseudonymous identity, verified contact channels, device enrollment and recovery.
2. Live world and simulation — geographic places, persistent characters, online sessions, presence, interactions and scenario execution.
3. Learning and production — interest-selected learning paths, skill evidence, missions, workplaces, businesses, facilities and simulated supply chains.
4. Economy and rights — virtual XP/resources first; real payments, property rights and transferable assets only after separate legal, operational, security and audit gates.

The world should be inspired by real life, but simulation outputs must never be represented as real municipal services, legal ownership, employment, credentials, money or investment returns unless a separately approved real-world contract actually provides that right.

## Stable identity, address and hologram conventions

Every durable world object receives:
- a stable opaque UUID or database identifier;
- a human-readable, non-secret slug for routing and discovery;
- a typed namespace (citizen, place, street, building, vehicle, profession, service, asset, scenario);
- a schema/protocol version;
- a canonical specification and SHA-256 digest for integrity/version comparison;
- provenance, source/license, lifecycle status and audit events.

The visual hologram is a rendered representation of the object, not proof of ownership and not itself a token. A digest proves that a particular canonical record matches a fingerprint; it does not prove that the record is true, scarce, valuable or legally transferable. Transferable rights require a distinct rights registry and explicit legal rules.

## Citizen account and trust

- A citizen's self-controlled Ed25519 key remains the primary pseudonymous identity; the private key stays on the user's device.
- Verified email and Iranian mobile number are contact/recovery/notification factors, not government identity proof.
- A contact can belong to only one active citizen account at a time.
- Verification codes are random, short-lived, attempt-limited and stored only as keyed hashes.
- New devices should be enrolled using a fresh device key and signed account approval. Device/browser fingerprints are risk signals only: they can be reset or spoofed and cannot guarantee one human or one physical handset.
- Account recovery must not silently replace the identity key. Use verified factors plus recovery delay, notification and an auditable recovery process.
- Avoid collecting IMEI, serial numbers, contact lists or unnecessary biometrics. Minimize retention and provide privacy controls.

## Player profile and lobby

The pre-game lobby is a persistent account hub, not a copy of another game's interface. It should include:
- player identity card, avatar preview, level, experience and chosen learning/career interests;
- character roster with one starter character initially available and later characters unlocked by transparent progression;
- wardrobe, cultural clothing collection, equipment presets and companion collection;
- achievements, mission history, skill tree, activity timeline and profile showcase;
- friends/team invitations, messages and privacy controls;
- settings for language, accessibility, graphics quality, audio and remappable controls;
- a clear launch/join-world action.

Locked items must disclose their unlock requirements. Virtual XP and simulated credits are not cash or withdrawable value.

## Live world architecture

- The server is the authority for character movement validation, inventory, mission results, cooldowns, combat outcomes and economy state.
- Clients send intent/input; they do not get to declare authoritative XP, balances, item ownership or match results.
- Real-time transport should use persistent WebSocket sessions with reconnect, sequence numbers, heartbeat and bounded message sizes. HTTP remains appropriate for profile/catalog reads and fallback.
- Use client prediction/interpolation for smooth motion while reconciling with authoritative snapshots.
- Separate world shards/regions from match instances. Use proximity-based replication and spatial interest management instead of broadcasting the entire city to every device.
- Presence is ephemeral; durable account/profile/progression state is stored independently.
- Deployments must be able to scale beyond a single sleeping free web instance before promising persistent, low-latency multiplayer.

## Geographic world and Tabriz

- Use licensed OpenStreetMap-derived road, building and place data with attribution and source/version tracking.
- Each road segment should have a stable internal ID, canonical name, local-language labels, geometry, direction/turn restrictions where available, and parent district/neighborhood.
- Street signs and minimap labels should be generated from the same authoritative geographic records, not separately typed into the scene.
- Store world position-to-geographic coordinate transforms and map-matching confidence. The player's marker must be derived from the authoritative position and shown on a north-oriented, zoomable minimap.
- Import the city in validated geographic tiles/regions, beginning with a well-defined Tabriz pilot area and expanding by district. Do not claim complete city coverage until every district and road dataset is checked.
- Keep a provider abstraction and cache. Public OSM tile and Nominatim endpoints have usage restrictions and no commercial SLA; do not treat them as an unlimited production map backend.

## Missions, skills and learning

A mission definition is data, not hard-coded UI:
- stable mission ID, version, profession/domain, level gate and prerequisites;
- learning objective, required skills, steps, evidence rules, estimated effort and accessibility mode;
- deterministic completion checks, reward table, replay/cooldown and anti-abuse rules;
- review policy and audit event.

Learning paths should be chosen by the player. Initial pathways should emphasize digital literacy, AI and data literacy, programming, cybersecurity and privacy, design, sustainable energy, water/environment, logistics, urban systems, manufacturing and entrepreneurship. A player's interests should be collected with explicit consent and used to improve recommendations, not to covertly profile them.

## Industry and city services

Model every profession and business as a versioned subsystem with explicit prerequisites and interfaces. A business progression may require:
1. character level and relevant verified skills;
2. site/land suitability and simulated permits;
3. facility design and safety/environmental standards;
4. equipment and utilities capacity;
5. staffing, training and role permissions;
6. production, quality control, logistics and customer demand;
7. operating costs, maintenance, taxes/fees in the simulation and transparent reporting.

Start with a small number of educationally useful, low-risk simulated businesses. Expand to vehicles, livestock, manufacturing, energy, water, communications, chemicals and other utilities only when their simulation rules, safety constraints, supply chains and maintenance models are ready.

## Ledger and future economy

Keep separate ledgers for:
- experience and levels;
- non-transferable virtual inventory/resources;
- participation/reputation;
- simulated business income/expenses;
- actual customer payments/refunds;
- any future transferable asset or token.

Use append-only event records and a double-entry ledger for value-bearing balances. Every transaction needs a unique ID, idempotency key, actor, asset type, debit/credit entries, timestamp, reason, policy version and reconciliation status. Never store user private wallet keys in the operator wallet. The operator treasury must be a separate role-controlled account with independent audit and withdrawal safeguards.

No token mining, market price, cash reward, tradable land or real property claim is activated by gameplay. Any future transferable asset needs independent legal review, threat modelling, custody design, audited issuance rules, reserves/backing disclosures where applicable, market-abuse controls and explicit approval.

## Privacy and telemetry

Use consent-based analytics, data minimization, retention limits, export/deletion workflows and a clear separation between essential session storage and optional analytics. Do not use covert cookies or infer sensitive attributes. Telemetry should be aggregated where possible; use it to improve performance and player-requested features, not to manipulate engagement.

## Delivery sequence

### Foundation A — account and profile
1. verified contact channels and secure recovery;
2. device enrollment and account security events;
3. persistent lobby/profile, avatar roster and inventory catalogue;
4. profile APIs and mobile landscape UI.

### Foundation B — live play
1. WebSocket gateway and authoritative session lifecycle;
2. server-validated movement and interactions;
3. region/shard and match-instance model;
4. player replication, team state, chat and anti-cheat telemetry.

### Foundation C — geographic world
1. licensed Tabriz roads/buildings/places import;
2. stable street/building identifiers and names;
3. minimap/geospatial coordinate transform;
4. in-world road signs and location-triggered mission framework.

### Foundation D — learning and productive life
1. profession/skill taxonomy and versioned mission engine;
2. player-selected learning paths;
3. simulated tools, vehicles and starter businesses;
4. land/facility/equipment/workforce requirements and transparent rules.

### Foundation E — economy and rights
1. double-entry virtual ledger and reconciliation;
2. simulated market and municipal service fees;
3. real payments only for actual disclosed services;
4. separate review and approval gates for any real-world rights or transferable assets.

## Release gates

A feature is not live merely because its schema or UI exists. Release evidence must include migration success, automated tests, API integration tests, security checks, deployment status, mobile browser checks and (for device-specific claims) a physical Android test. Public claims must match the verified deployment and the actual enabled capability.
