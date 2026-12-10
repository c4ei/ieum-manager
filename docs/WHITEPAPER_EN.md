# IEUM Chain Whitepaper

Version 1.0 · 2026.12 (post-quantum mainnet, 2026-12-06)

IEUM is a public ledger built in Rust to connect everyday services with digital assets. It combines PoS participation, BFT finality, ML-DSA post-quantum signatures with ieum1 addresses, JSON-RPC-style interfaces, QUIC-based P2P networking, independent-node verification, and a public explorer in one operable system.

## How IEUM complements existing cryptocurrencies

IEUM is a quantum-resistant cryptocurrency that addresses the quantum weakness of the elliptic-curve signatures used by Bitcoin and other existing cryptocurrencies.

| Threat | Bitcoin and existing designs | IEUM |
|---|---|---|
| Private-key recovery with Shor's algorithm | secp256k1 · Ed25519 signatures → vulnerable | Lattice-based ML-DSA (FIPS 204) → no known quantum attack |
| Harvest now, decrypt later (HNDL) | Elliptic-curve key exchange → vulnerable | X25519 + ML-KEM-768 hybrid |
| Block and address hashes | SHA-256 · Keccak | Kept (128-bit security even under Grover) |
| Migration | Bitcoin BIP-360 is a draft | Default since the 2026-12-06 mainnet |

Post-quantum cryptography protects against known quantum attacks; it does not guarantee absolute security.

## Verifiable core specifications

- Mainnet Chain ID: `21004`
- Consensus: weighted-validator proposal → prevote → precommit BFT
- Finality evidence: signed certificate backed by more than two-thirds of voting power
- Minimum target interval accepted by the implementation: `100 ms–15 s`; default `5 s`
- Whitepaper operating profile: `100 ms–5 s`
- Accounts/units: ieum1 addresses, ML-DSA signatures (NIST FIPS 204), 18 decimals (`1 IEUM = 10^18 wei`)
- Network: libp2p/QUIC, persistent Peer IDs, direct sync, certified snapshots/checkpoints

The 100 ms value is a configurable minimum target, not a throughput or time-to-finality guarantee. Observed results depend on validator count, consensus timeouts, network latency, and load.

## Cryptography

| Purpose | Scheme |
|---|---|
| Transaction signatures | ML-DSA (NIST FIPS 204) |
| Validator block signatures | ML-DSA-65 |
| Node-to-node transport | X25519 + ML-KEM-768 hybrid |
| Node updates | ML-DSA dual signatures |

The default address is a post-quantum ieum1 address. Legacy-signature 0x accounts can only transfer their balance to an ieum1 address.

## Mainnet transition

A new post-quantum ledger started on 2026-12-06. Balances of 70,099.997 IEUM were carried over from the previous ledger. Maximum supply and the allocation structure are unchanged.

## Supply structure

| Item | Amount |
|---|---|
| Maximum supply | 210,000,000 IEUM |
| Foundation | 21,000,000 IEUM (10%) |
| Node rewards | 188,929,900.003 IEUM (90%), halving yearly through the end of 2040 |
| Carried over from previous ledger | 70,099.997 IEUM |

Foundation address: `ieum1qxz6nwxygaagc5s0pgn9xzrvmjkmsfcg2dj82n3erlhktw28j3zswm776y6`. Circulating supply is shown as total issued − foundation − locked.

## Design principles

IEUM follows the JSON-RPC format (with ieum1 addresses and ML-DSA signatures); Solana's focus on latency-aware user experience; and the explicit proposal, prevote, precommit, and greater-than-two-thirds commit pattern documented by Cosmos/CometBFT. IEUM is an independent implementation. It does not claim another chain's security scale or full EVM equivalence, Solana-equivalent throughput, or Cosmos SDK/IBC support.

## Economics and transparency

IEUM supports value transfer, network fees, PoS validator participation and consensus rewards, and connections to AAH service experiences. The explorer reads total issued, circulating, and locked balances from chain RPC. Maximum supply, treasury allocations, lockups, and reward policies should follow versioned on-chain configuration and public policy.

Price appreciation, principal, liquidity, and continuing rewards are not guaranteed. This document is not investment advice.

## Security and disclosed risks

Validator, node identity, and user keys are separated. Independent RPC quorum, BFT certificates, snapshot signatures, and genesis/version consistency checks are used. The public Manager is read-only. Concentrated early validator membership, limited production history, the need for external security audits, and market, regulatory, and liquidity uncertainty remain disclosed risks.

## Roadmap

1. Expand automated failure, rejoin, restart, and signed-transaction E2E validation.
2. Publish validator entry and rotation procedures, concentration, and performance metrics.
3. Strengthen external audits, threat modeling, bug bounty, and responsible disclosure.
4. Connect Wallet, Cold Wallet, Explorer, and real-world use cases.

## Open source

- [IEUM Chain](https://github.com/c4ei/ieum-chain)
- [IEUM Wallet](https://github.com/c4ei/ieum-wallet)
- [IEUM Cold Wallet](https://github.com/c4ei/ieum-cold-wallet)
- [IEUM Manager](https://github.com/c4ei/ieum-manager)

## Technical references

- [Ethereum.org — Proof of Stake](https://ethereum.org/developers/docs/consensus-mechanisms/pos/)
- [Solana Docs — Transactions](https://solana.com/docs/core/transactions)
- [Cosmos Docs — CometBFT Specification](https://docs.cosmos.network/cometbft/latest/spec/CometBFT-Spec)
