# Suraya Wallet and Independent Blockchain — Architecture Roadmap

**Status:** Future architecture; no real wallet, token, blockchain, payment rail, or financial transaction is enabled by this document.

## 1. Product goal

A citizen should eventually have a wallet available inside their Suraya profile. The same wallet protocol should later be usable as a separate public wallet application, without requiring the user to keep a Suraya world profile open.

The long-term network is intended to support the world’s own economic and operational needs: value transfer, fees, digital ownership, services, marketplace settlement, and approved world actions. These use cases must be implemented as explicit applications and contracts on top of a verifiable ledger; the chain itself does not make every real-world action safe or lawful.

## 2. Separate the layers

### A. Citizen profile

The profile contains identity references, preferences, character state, and links to one or more wallet addresses. It must not contain a seed phrase or raw private key.

### B. Wallet client

The wallet is a client-side signing application, initially embedded in the citizen profile and later distributable as a standalone PWA/Android application.

- Generate keys on the user's device using audited cryptographic libraries and platform secure storage where available.
- Keep private keys and recovery material under user control; never send them to Suraya APIs.
- Display addresses, assets, balances, network identity, fees, and transaction status.
- Show a human-readable transaction preview and require explicit user confirmation before signing.
- Protect against wrong-network, malicious-address, replay, and phishing risks.
- Provide documented recovery and migration procedures before users store value.

A server-side custodial wallet is not the default design.

### C. Wallet service API

The backend may provide non-custodial support services: address-to-profile association, public chain data, fee estimates, transaction broadcast, transaction status, and risk checks. It must never ask for or receive seed phrases or private keys.

### D. Ledger and chain

The future independent network needs its own:
- chain ID and genesis configuration;
- consensus and validator membership rules;
- deterministic state transition rules;
- transaction format, signature domain, nonce/replay protection and fee rules;
- issuance, distribution, supply cap or emission schedule, and burn/sink policy;
- node software, RPC API, indexer, explorer, monitoring, and upgrade governance;
- testnet, adversarial testing, security review, incident response, and recovery plan.

No consensus algorithm or monetary supply is selected yet. It must be chosen after threat modelling and simulations, not for marketing or speed alone. Proof-of-work mining is not assumed.

## 3. Asset and accounting boundaries

Three concepts must remain distinct:

1. **Game progression:** XP, levels, badges and mission progress. These are currently virtual game attributes, not money or transferable assets.
2. **World utility credits:** a possible future non-cash unit for limited in-world utility. It must have a published issuance and redemption policy and must not be described as money unless it actually qualifies and is legally reviewed.
3. **Network-native asset:** a future on-chain asset with explicit supply, ownership, transfer, fee, governance and security rules.

Do not silently convert XP into a token, promise future exchange value, or imply that participation guarantees income.

## 4. Per-user wallet model

A citizen may link multiple wallets, and one wallet may be used independently of a Suraya profile.

The future data model should store only public and operational metadata, for example:
- wallet ID and chain ID;
- public address and address format;
- profile association and verification state;
- user-selected label;
- created/linked/revoked timestamps;
- optional public-key proof and signed consent;
- transaction references and reconciliation status.

Never store:
- seed phrases;
- raw private keys;
- wallet unlock passwords;
- recovery codes;
- unencrypted signing material.

Wallet association must use a fresh server challenge and a signature from the claimed address/key. Support unlinking and key rotation without deleting the public audit history.

## 5. Transaction lifecycle

1. A user selects an action and sees the exact destination, asset, amount, fee, network, and consequences.
2. The wallet verifies the chain ID and builds a canonical transaction.
3. The user explicitly approves and signs locally.
4. A broadcast adapter submits the signed transaction to the intended network.
5. The indexer tracks inclusion and finality.
6. The application reconciles the transaction against the requested operation using idempotency keys.
7. High-risk or irreversible world actions require a separate application-level authorization policy; possession of a valid signature alone does not grant administrator privileges.

Never display a transaction as complete merely because it was submitted. Distinguish pending, included, finalized, failed, and replaced.

## 6. Security gates before mainnet

- Independent cryptographic and protocol review.
- Threat model covering key theft, compromised devices, malicious RPC, replay, validator collusion, chain reorganization, denial of service, bridge risk and governance capture.
- Fuzzing, property tests, deterministic state-transition tests, test vectors and multi-client compatibility tests.
- Public testnet and adversarial test period.
- Reproducible node builds, signed releases, validator onboarding/offboarding and emergency pause/upgrade rules.
- Wallet recovery, transaction simulation, phishing protections and clear user warnings.
- Legal and regulatory review in every intended operating jurisdiction before public financial use.
- Transparent token/asset disclosure; no investment or return promises.

## 7. Build sequence

1. **Now — architecture only:** maintain separation between identity, world progression, wallet interface, ledger and chain.
2. **Before real funds — non-custodial wallet prototype:** local key generation, encrypted local vault, address display, sign/verify test messages, backup/restore drills on a test network only.
3. **Testnet:** build a small independent node and explorer, test transactions with valueless test assets, and measure reliability/security.
4. **Integration:** link wallet addresses to citizen profiles using signed challenges; keep wallet independently usable.
5. **World applications:** add audited marketplace, service settlement, ownership and governance modules only after each module's own permissions and safeguards pass review.
6. **Mainnet:** only after independent audits, stable operations, approved budget, and legal review.

## 8. Independence and portability

The chain must not be tied to Render, a single RPC vendor, a single wallet provider, or a single domain. Wallet clients must support a documented network configuration and multiple trusted RPC endpoints. Chain data must be exportable and independently verifiable. The Suraya world API should remain functional in read-only mode when the chain is unavailable.

The same wallet protocol should support:
- an embedded wallet panel in the citizen profile;
- a standalone public wallet app;
- future third-party clients through a versioned public protocol.

This document does not activate or promise any of those capabilities.
