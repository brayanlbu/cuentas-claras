# Cuentas Claras — Project Spec for Claude Code

> Solo build for the **Dev3pack Solana Hackathon** (Nov 27–29, 2026).
> Builder: Brayan (Maracaibo, Venezuela). Background: no-code/automation (WeWeb, Xano, Make), new to Solana/Rust.
> **Talk to Brayan in Spanish.** Code, comments, commits and README in English (UI copy in Spanish).

---

## 1. The product in one paragraph

Condominium (HOA) finances in Latin America are opaque: residents pay monthly fees and never see where the money goes; administrators can overspend or keep funds. **Cuentas Claras** moves the building's money into an **on-chain vault** that the admin does not control. Every fee, every expense and its invoice are public, and the Solana program **enforces the rules**: monthly budget caps per category, a petty-cash limit, an automatic reserve fund, and resident votes for extraordinary expenses. Vendors are paid directly from the vault — never through the admin.

- **Hook:** "El mismo recibo de condominio de siempre, pero ahora nadie puede inventarlo."
- **One-liner (≤120 chars, for the submission form):** "Cuentas claras para tu condominio: cada cuota y cada gasto on-chain, aprobado por vecinos y pagado directo al proveedor."
- **Why Solana:** cheap, fast stablecoin payments; Venezuelans already use USDT/USDC daily; the program (not a person) holds and releases funds.

---

## 2. Hard constraints (from the hackathon rules)

| Constraint | Implication |
|---|---|
| **Submission deadline: Sunday Nov 29, 07:00 UTC = Saturday Nov 28, 03:00 AM Caracas.** No extensions. | Target submitting **Saturday ~21:00–22:00 Caracas**. |
| **Smart Contract / Program Address is a required field** (devnet accepted). | Deploy the program to devnet **early** (Phase 0) and keep the same program ID. |
| **Must be open-source.** | Public GitHub repo. **Never commit keypairs, wallets or `.env` secrets.** |
| Built during the hackathon. | Fresh repo, no reused code from Brayan's employer. |
| Judging: AI agent scores **Product /10 + Technical /10**, then local judges. | Clear problem + polished main screen + a real, tested on-chain program. A clear README matters (the AI judge reads it). |

---

## 3. Environment notes

- Brayan's laptop is likely **Windows** → Anchor/Solana CLI must run inside **WSL2 (Ubuntu)**. Check the OS first and guide setup step by step.
- Toolchain: Rust (stable), Solana CLI (Agave), Anchor CLI via `avm`, Node 20+, pnpm or npm.
- Configure Solana CLI for devnet: `solana config set --url devnet`, create a dev wallet, airdrop SOL (`solana airdrop 2`; if rate-limited, use the web faucet at faucet.solana.com).
- **Fallback if local toolchain setup takes more than ~45 min:** build/deploy the Anchor program in **Solana Playground (beta.solpg.io)**, then copy the program code + IDL into the repo and continue with the frontend locally.
- **Power outages are frequent in Maracaibo:** commit and push after every working step. Deploy to devnet as soon as something compiles.

---

## 4. Tech stack (decided — do not change without asking)

- **On-chain:** Anchor (Rust), deployed to **devnet**.
- **Token:** a **mock USDC SPL mint (6 decimals) created by the seed script** on devnet. (Avoids devnet USDC faucet limits.) Label it "USDC (devnet)" in the UI.
- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS + `@solana/wallet-adapter` (Phantom) + `@coral-xyz/anchor` client using the generated IDL.
- **No database.** All state is read from the chain. Receipts/quotes are stored as a URL string (`receipt_uri`).
- **Hosting:** Vercel for the frontend.

---

## 5. Scope

### MUST (submission is not valid without these)
1. Anchor program with the accounts and instructions in §6, deployed to devnet, with tests for the key rules.
2. Seed script that creates a live-looking demo building.
3. Frontend with the 3 views in §7, the **"Recibo del mes"** view being the most polished.
4. Public repo + README (§9) + deployed frontend URL.

### SHOULD (if time allows, in this order)
1. Solana Explorer links for every transaction/expense.
2. Nice empty/error states (e.g. clear message when an expense exceeds the cap).
3. Mobile-first polish of the Recibo view.

### WON'T (explicitly out of scope — do not build)
- Automatic recurring payments (needs an off-chain crank). The admin presses "Pagar" and the program checks the cap.
- Fiat on-ramp, real bank/Pago Móvil integration.
- Multiple-building management UI (program supports many communities; UI shows one).
- Milestone-based payments, AI invoice verification, Coco Wallet mini app (possible later, separate task).
- User accounts/auth beyond wallet connection.

---

## 6. On-chain program spec (Anchor)

### Accounts

**Community** (PDA: `["community", admin, name]`)
- `admin: Pubkey`
- `name: String` (max 32)
- `mint: Pubkey` (mock USDC)
- `operating_vault: Pubkey`, `reserve_vault: Pubkey` (PDA-owned token accounts)
- `quorum_bps: u16` (e.g. 5000 = 50% of units must vote)
- `reserve_bps: u16` (e.g. 1000 = 10% reserve surcharge on top of each fee)
- `petty_cash_cap: u64` (per period)
- `petty_cash_spent: u64`
- `current_period: u32` (month index, starts at 1)
- `unit_count: u16`, `category_count: u16`, `proposal_count: u32`, `expense_count: u64`
- `bump`

**Unit** (PDA: `["unit", community, label]`)
- `community`, `owner: Pubkey`, `label: String` (e.g. "Apto 3B", max 16)
- `aliquot_bps: u16` (share of monthly budget; all units should sum to 10000)
- `last_paid_period: u32`

**BudgetCategory** (PDA: `["category", community, name]`)
- `community`, `name: String` (max 32), `monthly_cap: u64`, `spent_this_period: u64`, `period: u32`

**Expense** (PDA: `["expense", community, expense_count]`)
- `community`, `kind: enum { Budget, PettyCash, Extraordinary }`, `category: Option<Pubkey>`
- `vendor: Pubkey`, `amount: u64`, `description: String` (max 64), `receipt_uri: String` (max 200)
- `period: u32`, `timestamp: i64`

**Proposal** (PDA: `["proposal", community, proposal_count]`)
- `community`, `description` (max 64), `amount`, `vendor`, `quote_uri` (max 200)
- `source: enum { Operating, Reserve }`
- `yes_votes: u16`, `no_votes: u16`, `deadline: i64`, `executed: bool`

**VoteRecord** (PDA: `["vote", proposal, unit]`) — existence prevents double voting.

### Instructions

| # | Instruction | Who | Rules |
|---|---|---|---|
| 1 | `create_community(name, quorum_bps, reserve_bps, petty_cash_cap)` | admin | Creates Community + both vaults. |
| 2 | `add_unit(label, owner, aliquot_bps)` | admin | Increments `unit_count`. |
| 3 | `set_budget_category(name, monthly_cap)` | admin | Create or update a category. |
| 4 | `pay_fee()` | unit owner | `base = total_monthly_budget × aliquot_bps / 10000` where `total_monthly_budget = sum(category caps) + petty_cash_cap` (pass categories as remaining accounts, or store a running `monthly_budget` on Community — pick the simpler one and document it). `reserve = base × reserve_bps / 10000`. Transfer `base` → operating vault, `reserve` → reserve vault. Fail if already paid this period. Set `last_paid_period = current_period`. |
| 5 | `spend_from_budget(amount, description, receipt_uri)` | admin | Category must be in current period (reset `spent_this_period` if `period` is stale). **Fail with `BudgetCapExceeded` if `spent + amount > monthly_cap`.** Transfer from operating vault **directly to vendor**. Create Expense. `receipt_uri` required (non-empty). |
| 6 | `spend_petty_cash(amount, description, receipt_uri)` | admin | **Fail with `PettyCashCapExceeded`** if over `petty_cash_cap` this period. Vendor = recipient account passed in. Create Expense. |
| 7 | `create_proposal(description, amount, vendor, quote_uri, deadline, source)` | admin | For extraordinary repairs or reserve usage. |
| 8 | `vote(approve: bool)` | unit owner | One vote per unit (VoteRecord). Fail after deadline. |
| 9 | `execute_proposal()` | anyone | Executable if (a) `yes + no >= quorum` **and** `yes > no` **and** deadline passed, **or** (b) `yes > unit_count / 2` (absolute majority, so the demo doesn't have to wait). Transfer from chosen vault **directly to vendor**. Mark executed. Create Expense (kind Extraordinary). |
| 10 | `advance_period()` | admin | `current_period += 1`, reset `petty_cash_spent`. |

### Custom errors
`Unauthorized`, `BudgetCapExceeded`, `PettyCashCapExceeded`, `AlreadyPaidThisPeriod`, `AlreadyVoted`, `VotingClosed`, `ProposalNotApproved`, `ProposalAlreadyExecuted`, `ReceiptRequired`, `InsufficientVaultFunds`.

### Tests (Anchor/TS) — must pass before frontend work
- Fee payment splits correctly between operating and reserve vaults.
- `spend_from_budget` succeeds under cap and **fails over cap**.
- Petty cash cap enforced.
- Double payment in same period fails.
- Double voting fails; approved proposal pays the vendor; rejected one cannot execute.
- Funds never go to the admin's wallet unless the admin is the vendor (document this).

---

## 7. Frontend spec

Spanish UI, clean and modern, mobile-first. Light theme with one accent color. Display amounts as `$1,234.00`.

### View 1 — "Recibo del mes" (`/`) — PUBLIC, the hero screen
- Building name, month selector (period), reserve fund + operating balance cards.
- **Ingresos:** list of units with ✅ Pagado / ⏳ Pendiente (moroso) and amount.
- **Gastos por categoría:** progress bar spent vs cap for each budget category + petty cash bar. Green under cap, amber near cap.
- **Detalle de gastos:** each expense with type badge (Presupuesto / Caja chica / Extraordinario), vendor (shortened address or label), amount, description, "Ver factura" link, "Ver en Solana Explorer" link.
- **Propuestas:** open and executed proposals with vote counts.
- Works without a wallet connected (read-only).

### View 2 — "Vecino" (`/vecino`) — wallet connected
- My unit, my aliquot, my fee this month (base + reserve breakdown), **"Pagar cuota"** button.
- Open proposals with **Aprobar / Rechazar** buttons and quote link.
- My payment history.

### View 3 — "Administración" (`/admin`) — admin wallet only
- Add units, set budget categories.
- Register expense: choose Budget category / Caja chica, vendor address, amount, description, receipt URL. Show the program error in friendly Spanish (e.g. "Este gasto supera el presupuesto de Vigilancia para este mes").
- Create proposal, execute approved proposals, advance month.

---

## 8. Seed script (`scripts/seed.ts`)

Creates on devnet:
- Mock USDC mint; mint balances to 6 demo resident wallets (keypairs saved locally in a **gitignored** folder) and fund them with a little SOL.
- Community **"Residencias Los Samanes"**, quorum 50%, reserve 10%, petty cash $50.
- 6 units ("Apto 1A" … "Apto 3B") with aliquots summing to 10000.
- Categories: Vigilancia $400, Limpieza $200, Ascensor (mantenimiento) $150, Electricidad áreas comunes $120.
- 4 of 6 units paid this month (2 morosos).
- 3–4 budget expenses + 1 petty cash expense with sample receipt URLs (images in `/public/receipts/`).
- One open proposal: "Reparar bomba de agua – $300" with 2 yes votes.
- Print the community address and program ID at the end.

---

## 9. Repo, README and submission

```
/programs/cuentas-claras     Anchor program
/tests                       Anchor tests
/app                         Next.js frontend
/scripts/seed.ts             Demo data
README.md
```

`.gitignore` must include: `target/`, `node_modules/`, `.env*`, `*.json` keypairs folder (e.g. `/keys/`), `.anchor/`.

**README sections:** Problem (Venezuela/LatAm context, 3–4 lines) → Solution → How it works (the 3 spending rules + reserve fund + votes) → Screenshots → Program ID (devnet) + Explorer link → Live demo URL → Tech stack → How to run locally → Roadmap (recurring auto-payments, fiat on-ramp, Coco Wallet mini app, milestone payments, municipalities/communities).

**Submission form fields to prepare:** project name, one-liner, partner track (Best App Overall on Solana; consider DeFi), category, "vibecoded with NoahAI?" (answer honestly: **No** if built with Claude Code), "built during the hackathon", program address, description (≤300 words), tech stack, images, repo/demo/video links.

**Demo video (2–3 min) script:** problem in 20s → Recibo del mes → resident pays fee (show split to reserve) → admin pays Vigilancia under cap ✅ → admin tries to overspend → program rejects ❌ → residents vote the water pump → vendor paid directly → closing line with the hook.

---

## 10. Timeline (Caracas time, UTC-4)

| When | Phase | Done when |
|---|---|---|
| Fri 19:00–20:30 | **0. Setup** | Toolchain works, repo pushed, empty Anchor program **deployed to devnet** (program ID known). |
| Fri 20:30–01:00 | **1. Program** | All 10 instructions + tests passing, redeployed to devnet, seed script runs. |
| Sat 07:00–10:00 | **2. Frontend core** | Recibo + Vecino views working against devnet. **Bring this to the 10:00 AM feedback session.** |
| Sat 10:30–15:00 | **3. Admin + polish** | Admin view, error messages, Explorer links, deployed on Vercel. |
| Sat 15:00–20:00 | **4. Ship** | README, screenshots, demo video recorded. |
| **Sat 21:00–22:00** | **Submit** | Form submitted. (Hard deadline 03:00 AM Sunday.) |

---

## 11. Working rules for Claude Code

1. **Small steps.** One instruction/feature at a time → build → test → commit → push.
2. **Don't expand scope.** If something isn't in §5 MUST/SHOULD, ask Brayan first.
3. Explain what you're doing **briefly in Spanish**; Brayan is learning Solana, so give a one-line "why" for non-obvious Solana concepts (PDAs, ATAs, rent, signers).
4. **Security:** never print or commit private keys; keep keypairs in a gitignored `/keys/` folder.
5. If the local toolchain blocks progress for more than ~45 minutes, propose the Solana Playground fallback (§3).
6. Before Phase 2, confirm the program ID in `Anchor.toml`, `lib.rs` (`declare_id!`) and the frontend config all match.
7. Keep a short `PROGRESS.md` checklist updated so work can resume after a power outage.
