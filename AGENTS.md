# AGENTS.md
- Testnet only. Never use or request mainnet keys. Keys come from env vars (`ORBITGUARD_OWNER_SECRET`, `ORBITGUARD_AGENT_SECRET`); never write them to files.
- Contract: `contracts/orbitguard` (Rust, soroban-sdk 30). Tests: `cargo +stable test`.
- TS policy mirror: `policy/` (`npm test`). Keep reasons and day-window logic identical to the contract.
