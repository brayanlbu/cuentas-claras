# Cuentas Claras — Progress

Resume here after any interruption. Times are Caracas (UTC-4).

## Phase 0 — Setup (Fri 19:00–20:30)
- [x] Local git repo + `.gitignore` (keys, target, node_modules, .env*, .anchor)
- [x] Public GitHub repo `cuentas-claras` connected as `origin`
- [x] Toolchain: Rust 1.97, Solana CLI 4.4.2 (Agave), Anchor 1.2.2 via avm, Node 22
- [x] Solana CLI on devnet + dev wallet in `/keys/` + SOL (web faucet)
- [x] `anchor init` + empty program deployed to devnet (+ IDL on-chain)
- [x] Program ID: `HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym`
  - Explorer: https://explorer.solana.com/address/HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym?cluster=devnet
  - Upgrade authority (dev wallet): `E6zFBYhF6HYS8PYaY9C4Q2fcrZLsvdYhtokzsBw1aPpN`

## Phase 1 — Program (Fri 20:30–01:00)
- [ ] Accounts: Community, Unit, BudgetCategory, Expense, Proposal, VoteRecord
- [ ] Instructions 1–10 (see CLAUDE.md §6)
- [ ] Tests passing
- [ ] Redeployed to devnet
- [ ] `scripts/seed.ts` runs

## Phase 2 — Frontend core (Sat 07:00–10:00)
- [ ] Program ID matches in Anchor.toml, lib.rs, frontend config
- [ ] Recibo del mes (`/`)
- [ ] Vecino (`/vecino`)

## Phase 3 — Admin + polish (Sat 10:30–15:00)
- [ ] Administración (`/admin`)
- [ ] Friendly Spanish errors, Explorer links
- [ ] Deployed on Vercel

## Phase 4 — Ship (Sat 15:00–20:00)
- [ ] README + screenshots
- [ ] Demo video

## Submit (Sat 21:00–22:00) — hard deadline Sun 03:00 Caracas
- [ ] Form submitted

## Environment notes (cloud container)
- Keypairs live only in `/keys/` (gitignored): `dev-wallet.json`, `program-keypair.json`.
  Back them up off the container; losing `program-keypair.json` + wallet = no more upgrades.
- PATH: `~/.local/bin` (anchor -> ~/.avm/bin/anchor-1.2.2), `~/.cargo/bin`,
  `~/.local/share/solana/install/active_release/bin`.
- GitHub API is rate-limited from this IP, so: call the anchor binary directly (avm proxy
  fails), and platform-tools v1.57 was installed by hand into `~/.cache/solana/v1.57/`.
- Node fetch needs `NODE_USE_ENV_PROXY=1` (e.g. for `anchor idl init/upgrade`).
- `solana airdrop` is rate-limited here; use https://faucet.solana.com.
