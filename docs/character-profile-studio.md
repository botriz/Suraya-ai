# Citizen Character Studio · v0.37.0

## Character generation
The profile studio uses Ara 3D Gen as a browser-side parametric human generator. The selected citizen role maps to an approved preset; body build, hair style, hair tint and outfit tint are passed as character parameters. Mobile viewports use low detail; larger viewports use medium detail. The generator returns a skinned Three.js character and an idle clip; the profile preview updates its face, body and outfit when the user changes settings. If the generator CDN is unavailable, the page falls back to the repository's generated human GLB, then to the procedural preview.

Ara's MakeHuman-derived anatomy data is CC0; the Ara CLI/library is MIT-licensed. Character and animation licensing notices are retained with the project. See https://ara3dgen.com/docs/characters/ and https://ara3dgen.com/docs/cli/.

## Profile capabilities
- Persistent character name, biography, role preset, body build, hair, outfit colours, companion and banner.
- Persistent deterministic face variation seed; a new face preserves the rest of the chosen character.
- Career panel uses actual server values: level, confirmed XP, approved missions and placed buildings.
- Collection and social panels are scaffolding for future real inventory, achievements, teams, groups and scenario records. They must not fabricate items, social counts, wins or match statistics.
- Public citizen card reads only the existing public-profile endpoint. It is unavailable unless the owner explicitly sets profile visibility to public.

## Security and product constraints
Appearance presets and user settings are validated server-side; arbitrary HTML, unknown keys and unapproved color values are rejected. Profile visibility is private by default. Public cards omit private identity keys, private preferences and account secrets.
No payments, transferable cosmetics, paid items, real-money rewards or covert behavioural tracking are enabled. Optional analytics and personalization require explicit consent. The profile is designed to support future story, cooperative, exploration, creation and competitive scenarios without binding the citizen identity to one game mode.

## Scenario-ready identity showcase
- The profile includes a citizen motto, preferred scenario family, preferred team role and playstyle.
- These values are persisted in the existing authenticated `profile_preferences` JSON object and validated against server-side allowlists.
- They are preference signals for future scenario discovery and team composition, not skill claims, competitive ranks, unlocks or rewards.
- Public profile rendering must continue to expose only explicitly approved fields; private preferences must not be copied to public cards without a separate opt-in field and endpoint review.
