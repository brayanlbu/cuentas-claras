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
- [x] Accounts: Community, Unit, BudgetCategory, Expense, Proposal, VoteRecord
- [x] Instructions 1–10 (see CLAUDE.md §6)
- [x] Tests passing (21) — see "Running tests" below
- [x] Redeployed to devnet (381 KB) + IDL upgraded
- [x] `scripts/seed.ts` runs on localnet (idempotent)
- [x] Seed run on devnet — community `GsUSMpP12y8M83fC3irAPN8hQ96Pf6PDFk72DLdC3eVY`, Apto 3B owned by Brayan's Phantom `EZWe…Ro9`

- [x] Budget governance: budget changes after setup require resident votes (BudgetProposal, 4 new ix, 26 tests), redeployed to devnet (437 KB)

## Phase 2 — Frontend core (Sat 07:00–10:00)
- [x] Program ID matches in Anchor.toml, lib.rs, frontend config
- [x] Recibo del mes (`/`) — reads devnet
- [x] Vecino (`/vecino`) — wired, needs Phantom test by Brayan

## Phase 3 — Admin + polish (Sat 10:30–15:00)
- [x] Administración (`/admin`) — wired, needs Phantom test (import dev wallet)
- [ ] Friendly Spanish errors, Explorer links
- [x] Deployed on Vercel: https://cuentas-claras-xi-mocha.vercel.app (root dir `app`, auto-deploys from main)

## Phase 4 — Ship (Sat 15:00–20:00)
- [x] README + docs/SUBMISSION.md with live URL and live screenshots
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

## Running tests (this container)
`anchor test` can't start its own validator here (no IPv6 → port check fails), so:
```
solana-test-validator --reset --quiet --ledger /tmp/ledger \
  --upgradeable-program HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym target/deploy/cuentas_claras.so keys/dev-wallet.json &
solana -u localhost airdrop 100 -k keys/dev-wallet.json
anchor test --provider.cluster localnet --skip-local-validator --skip-deploy
```
On a normal machine: `anchor test --provider.cluster localnet --validator legacy`.

## Design notes
- `Community.monthly_budget` = running sum of category caps (updated in `set_budget_category`),
  so `pay_fee` needs no remaining accounts. Fee base = (monthly_budget + petty_cash_cap) × aliquot.
- Vaults are token accounts at PDAs `["operating"|"reserve", community]`, authority = community PDA.
- Double vote → `AlreadyVoted` (vote record uses init_if_needed + check).
- Seed deposits an initial $1,200 reserve fund directly into the reserve vault.

- Websockets (wss://) are blocked by the proxy here: seed.ts confirms txs by polling. Browsers are unaffected.
- Frontend defaults to devnet chain mode (no env vars needed on Vercel). NEXT_PUBLIC_USE_MOCK=true = demo data.
