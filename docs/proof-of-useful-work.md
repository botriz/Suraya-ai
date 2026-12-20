# Suraya Proof-of-Useful-Work (SPUW) v1

## Purpose
SPUW is a useful-activity and provenance protocol foundation for the simulated world. It is not a cryptocurrency and does not create real commodities or money.

## Material identity
Each material has a versioned specification anchored to real-world chemistry/material science. A canonical JSON representation is SHA-256 fingerprinted. The fingerprint detects specification changes; it does not prove a physical sample exists or certify its assay.

Initial definitions cover copper, iron, bronze, silver, gold, diamond and ruby. Properties and industrial use-cases are references for simulation design, not industrial certification.

## Useful work
Supported work classes: survey, extraction, refining, manufacturing and research. A bounded deterministic formula produces a proposed virtual contribution amount based on quantity, quality and source verification. Evidence is required and human review is mandatory. Replays are prevented by unique receipt and idempotency identifiers at persistence time.

## Audit chain
A receipt contains the prior receipt hash and a SHA-256 hash of canonical receipt content. Any change to a receipt changes its fingerprint. The database migration creates the append-only-oriented receipt store and chain head; database permissions and transactional write APIs must be completed before production issuance.

## Mining distinction
SPUW does not use a wasteful hash puzzle as the source of value. It verifies useful work. SHA-256 is used for identity, integrity and auditability, not for creating physical materials. Material quantities must be constrained by finite site reserves and recorded extraction/processing yields.

## Safety and launch boundary
- No automatic issuance.
- Human verification required.
- No fiat, crypto or redeemable value.
- No transferability.
- No public mining/claim endpoint in this foundation release.
- No real-world land title or commodity ownership is created.
- Real-world value requires independently verified goods/services, contracts, settlement, fraud controls and legal review.
