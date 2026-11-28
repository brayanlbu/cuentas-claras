# Cuentas Claras

> **"El mismo recibo de condominio de siempre, pero ahora nadie puede inventarlo."**

Cuentas claras para tu condominio: cada cuota y cada gasto on-chain, aprobado por vecinos y pagado directo al proveedor.

`Solana devnet` · `Anchor 1.2.2` · `Next.js` · `USDC (devnet)` · `15 instructions` · `29 passing tests` · `Open source (MIT)`

**▶ Live demo:** https://cuentas-claras-xi-mocha.vercel.app · **Program (devnet):** [`HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym`](https://explorer.solana.com/address/HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym?cluster=devnet)

---

## The problem

In Venezuela and across Latin America, residents pay a monthly condominium (HOA) fee and then get a one-page *recibo* with a few totals. Nobody sees the invoices, nobody knows where the money went, and nobody can check it. Administrators can overspend, pay friends, or simply keep funds, and residents only find out when the water pump breaks and "there is no money for the repair."

## The solution

**Cuentas Claras** moves the building's money into an **on-chain vault that the administrator does not control**. A Solana program, not a person, holds the funds and releases them only when the building's rules are met:

- Every fee, every expense and its invoice link are **public** and readable by anyone, without a wallet.
- Vendors are paid **directly from the vault**: money never passes through the administrator's wallet.
- The program **enforces** monthly budget caps, a petty-cash limit, an automatic reserve fund, and resident votes for extraordinary expenses.

Payments use stablecoins (mock USDC on devnet), which Venezuelans already use every day.

---

## How it works

### The fee

Each apartment has an aliquot (`aliquot_bps`, its share of the building; all units add up to at most 100%). The monthly fee is computed on-chain:

```
total_monthly_budget = sum(category monthly caps) + petty_cash_cap
base                 = total_monthly_budget × aliquot_bps / 10000   → operating vault
reserve surcharge    = base × reserve_bps / 10000                   → reserve vault
```

Example from the demo building ("Residencias Los Samanes", budget $870 + $50 petty cash = $920, reserve 10%): *Apto 1A* (18%) pays **$165.60** to the operating vault + **$16.56** to the reserve fund. A unit can pay only once per period (`AlreadyPaidThisPeriod`).

### The three spending rules

| Rule | Where the money comes from | What the program enforces |
|---|---|---|
| **1. Budget categories** (Vigilancia, Limpieza, …) | Operating vault | `spent_this_period + amount ≤ monthly_cap`, otherwise **`BudgetCapExceeded`**. A receipt URL is mandatory (`ReceiptRequired`). |
| **2. Petty cash** (*caja chica*) | Operating vault | Total petty-cash spending per period `≤ petty_cash_cap`, otherwise **`PettyCashCapExceeded`**. Receipt mandatory. |
| **3. Extraordinary expenses** (repairs, using the reserve) | Operating **or** reserve vault (chosen in the proposal) | Residents vote, one vote per unit. Paid only to the vendor named in the proposal, only once. |

**Automatic reserve fund:** every fee payment sends the `reserve_bps` surcharge straight to a separate reserve vault. The only way out of the reserve vault is an approved proposal.

**Approval rule for proposals** (`execute_proposal`, callable by anyone):

- **(a) Absolute majority:** `yes_votes > unit_count / 2` → executable immediately; or
- **(b) After the deadline:** `yes + no ≥ ceil(unit_count × quorum_bps / 10000)` **and** `yes > no`.

Voting closes at the deadline (`VotingClosed`); a unit cannot vote twice (`AlreadyVoted`).

### Residents also vote the budget itself

Caps only protect residents if the admin cannot simply raise them. So **once the building has units, every budget change is a vote**:

- Raising or lowering a category's monthly cap, creating a new category, or changing the petty-cash cap → the admin opens a **budget proposal** (`create_budget_proposal`), residents vote (`vote_budget`, same one-vote-per-unit rule), and only an approved proposal is applied (`execute_budget_proposal` / `execute_petty_cash_proposal`, callable by anyone).
- Calling `set_budget_category` directly fails with **`BudgetChangeRequiresVote`**. It only works during setup, before the first unit is added.
- The same approval rule as payment proposals applies, and the old cap is stored in the proposal so voters see "Vigilancia: $400 → $450".

### Money flow

```mermaid
flowchart LR
    R["Residents<br/>(unit owners)"] -- "pay_fee: base" --> OV[("Operating vault<br/>PDA-owned")]
    R -- "pay_fee: reserve surcharge" --> RV[("Reserve vault<br/>PDA-owned")]
    OV -- "spend_from_budget<br/>(category cap)" --> V["Vendor token account"]
    OV -- "spend_petty_cash<br/>(petty cash cap)" --> V
    OV -- "execute_proposal<br/>(residents' vote)" --> V
    RV -- "execute_proposal<br/>(residents' vote)" --> V
    A["Admin"] -. "only signs / triggers<br/>never holds funds" .-> OV
```

### Why the admin cannot take the money

- **The vault authority is the Community PDA**, not the admin. A PDA (Program Derived Address) has no private key: only the program can sign for it, and it only does so inside instructions that checked the rules first (`transfer_from_vault` in `utils.rs`).
- **Transfers go to the vendor's token account**, and every payment creates a public `Expense` record (vendor, amount, description, receipt link, period, timestamp).
- **For proposals, the vendor is checked on-chain**: the receiving token account must belong to the vendor residents voted for (`InvalidVendor`), and must come from the vault chosen in the proposal.
- **Documented limitation:** for budget and petty-cash spending, the vendor is chosen by the admin at payment time. If the admin passes their own token account, they *are* the vendor: the payment is still limited by the category cap / petty-cash cap, still needs a receipt, and is publicly recorded with the admin's address as the vendor, so residents can see it. Tests assert that a normal vendor payment leaves the admin's balance unchanged.

---

## On-chain program

**Program ID (devnet):** [`HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym`](https://explorer.solana.com/address/HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym?cluster=devnet)

Source: [`programs/cuentas-claras/src/`](programs/cuentas-claras/src/) · IDL published on-chain.

### Accounts

| Account | PDA seeds | Holds |
|---|---|---|
| `Community` | `["community", admin, name]` | Admin, name, mint, both vaults, `quorum_bps`, `reserve_bps`, `petty_cash_cap` / `petty_cash_spent`, `monthly_budget` (running sum of category caps), `total_aliquot_bps`, `current_period`, counters |
| Operating vault | `["operating", community]` | SPL token account, authority = Community PDA |
| Reserve vault | `["reserve", community]` | SPL token account, authority = Community PDA |
| `Unit` | `["unit", community, label]` | Owner wallet, label (e.g. "Apto 3B"), `aliquot_bps`, `last_paid_period` |
| `BudgetCategory` | `["category", community, name]` | `monthly_cap`, `spent_this_period`, `period` (reset lazily when stale) |
| `Expense` | `["expense", community, expense_count (u64 LE)]` | Kind (Budget / PettyCash / Extraordinary), category, vendor, amount, description, `receipt_uri`, period, timestamp |
| `Proposal` | `["proposal", community, proposal_count (u32 LE)]` | Description, amount, vendor, `quote_uri`, source vault, yes/no votes, deadline, executed |
| `BudgetProposal` | `["budget_proposal", community, proposal_count (u32 LE)]` | Category name (or petty cash), `old_cap` → `new_cap`, yes/no votes, deadline, executed. Shares the proposal counter with `Proposal`. |
| `VoteRecord` | `["vote", proposal, unit]` | Existence = this unit already voted (works for both proposal kinds); stores the vote direction |

Design choice: `Community.monthly_budget` is kept in sync whenever a category cap changes (setup or approved budget proposal), so `pay_fee` needs no remaining accounts to compute the fee.

### Instructions

| # | Instruction | Signer | Rule enforced |
|---|---|---|---|
| 1 | `create_community(name, quorum_bps, reserve_bps, petty_cash_cap)` | admin | Creates the Community PDA and both PDA-owned vaults; validates bps ≤ 10000. |
| 2 | `add_unit(label, owner, aliquot_bps)` | admin | Sum of all aliquots cannot exceed 100% (`AliquotOverflow`). |
| 3 | `set_budget_category(name, monthly_cap)` | admin | **Setup only** (no units yet): creates/updates a category. Afterwards fails with `BudgetChangeRequiresVote`. |
| 4 | `pay_fee()` | unit owner | Computes base + reserve on-chain, splits into the two vaults, once per period. |
| 5 | `spend_from_budget(amount, description, receipt_uri)` | admin | Category cap per period, receipt required, vault → vendor, creates `Expense`. |
| 6 | `spend_petty_cash(amount, description, receipt_uri)` | admin | Petty-cash cap per period, receipt required, vault → vendor, creates `Expense`. |
| 7 | `create_proposal(description, amount, vendor, quote_uri, deadline, source)` | admin | Deadline in the future; source = Operating or Reserve vault. |
| 8 | `vote(approve)` | unit owner | One vote per unit (`VoteRecord`), only before the deadline. |
| 9 | `execute_proposal()` | anyone | Approval rule above; pays the voted vendor from the chosen vault; once; creates `Expense` (Extraordinary). |
| 10 | `advance_period()` | admin | `current_period += 1`, resets petty cash (category counters reset lazily). |
| 11 | `create_budget_proposal(category_name, is_petty_cash, new_cap, deadline)` | admin | Proposes a new category cap (or new category) or a new petty-cash cap; records the old cap. |
| 12 | `vote_budget(approve)` | unit owner | One vote per unit, only before the deadline. |
| 13 | `execute_budget_proposal()` | anyone | Same approval rule; applies the new category cap (creating the category if new) and updates `monthly_budget`; once. |
| 14 | `execute_petty_cash_proposal()` | anyone | Same approval rule; applies the new petty-cash cap; once. |
| 15 | `close_vote_record()` | anyone | Once a proposal is executed or past its deadline, closes a vote record and **refunds its rent deposit to the unit owner** (enforced), so voting costs residents nothing beyond the network fee. Fails with `VotingStillOpen` before that. |

All vault transfers use `transfer_checked`, all arithmetic is checked, and all text fields are length-validated.

### Custom errors

`Unauthorized` · `BudgetCapExceeded` · `PettyCashCapExceeded` · `AlreadyPaidThisPeriod` · `AlreadyVoted` · `VotingClosed` · `ProposalNotApproved` · `ProposalAlreadyExecuted` · `ReceiptRequired` · `InsufficientVaultFunds` · plus validation errors `InvalidText`, `InvalidBps`, `AliquotOverflow`, `InvalidAmount`, `InvalidDeadline`, `InvalidVendor`, `MathOverflow`, `BudgetChangeRequiresVote` (budget governance) and `VotingStillOpen` (vote refunds).

The frontend maps each one to a friendly Spanish message, e.g. *"Este gasto supera el presupuesto de Vigilancia para este mes."*

### Tests — 29 passing ([`tests/cuentas-claras.ts`](tests/cuentas-claras.ts))

| Area | What is proven |
|---|---|
| Setup | Both vaults are owned by the Community PDA · `monthly_budget` tracks category caps (create + update) · aliquots above 100% are rejected · non-admins cannot configure the community |
| Fees | A fee splits exactly between operating and reserve vaults · a second payment in the same period fails · nobody can pay for someone else's unit · the whole building's fees add up |
| Budget spending | Under-cap spend pays the vendor directly and **the admin's balance does not change** · over-cap spend fails with `BudgetCapExceeded` · blank receipt fails with `ReceiptRequired` · non-admin spend fails |
| Petty cash | Cap enforced per period (`PettyCashCapExceeded`) |
| New period | `advance_period` resets petty cash and category counters · spending more than the vault holds fails (`InsufficientVaultFunds`) · a unit can pay again in the new month |
| Proposals | Double vote fails (`AlreadyVoted`) · not enough votes → `ProposalNotApproved` · majority-approved proposal pays the vendor from the reserve · wrong vault or a token account not owned by the voted vendor (e.g. the admin's) is rejected · cannot execute twice · voting closes at the deadline · a rejected proposal (quorum reached, yes ≤ no) cannot execute |
| Budget governance | After setup the admin cannot change caps directly (`BudgetChangeRequiresVote`) · a cap increase applies only after a majority approves, updating `monthly_budget` · a new category can be created by vote · the petty-cash cap changes only by vote (and only through its own instruction) · a rejected budget change is never applied · double vote / double execution fail |
| Vote deposit refund | A vote cannot be closed while voting is open (`VotingStillOpen`) · the refund can only go to the unit owner · after execution the full rent deposit returns to the voter and the proposal keeps its count |

---

## Screenshots

Live site reading the devnet program ([cuentas-claras-xi-mocha.vercel.app](https://cuentas-claras-xi-mocha.vercel.app)):

| Recibo del mes (mobile) | Budget change vote |
|---|---|
| ![Recibo del mes, mobile](docs/screenshots/recibo-mobile.png) | ![Budget proposal card](docs/screenshots/recibo-budget.png) |

**Recibo del mes (desktop, live devnet data)**

![Recibo del mes, desktop](docs/screenshots/recibo-desktop.png)

| Vecino (mobile, demo mode) | Administración (desktop, demo mode, program rejection in Spanish) |
|---|---|
| ![Vecino view, mobile](docs/screenshots/vecino-mobile.png) | ![Admin view, desktop](docs/screenshots/admin-desktop.png) |

### The three views

- **"Recibo del mes"** (`/`, public, no wallet needed): building name, month selector, operating and reserve balances, *Ingresos* (each unit *Pagado* / *Pendiente*), *Gastos por categoría* (spent vs cap bars, including petty cash), *Detalle de gastos* (type badge *Presupuesto* / *Caja chica* / *Extraordinario*, vendor, amount, "Ver factura", "Ver en Solana Explorer"), *Propuestas* with vote counts, and *Cambios de presupuesto* (cap changes awaiting the residents' vote).
- **"Vecino"** (`/vecino`, wallet connected): my unit and aliquot, this month's fee with base + reserve breakdown, **"Pagar cuota"**, open proposals with **Aprobar / Rechazar** and the vendor's quote, my payment history.
- **"Administración"** (`/admin`, admin wallet only): add units, propose budget changes (residents vote them), apply approved changes, register a budget or petty-cash expense, create and execute proposals, close the month.

---

## Live demo

**Live demo:** [cuentas-claras-xi-mocha.vercel.app](https://cuentas-claras-xi-mocha.vercel.app). Opens read-only, no wallet needed. Connect Phantom on **devnet** for the *Vecino* and *Administración* views.

**Demo video:** _coming soon_

---

## Tech stack

- **On-chain:** Rust, Anchor 1.2.2 (`anchor-spl` token interface), Solana devnet (Agave CLI)
- **Token:** mock USDC SPL mint (6 decimals) created by the seed script, shown as "USDC (devnet)"
- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, `@solana/wallet-adapter` (Phantom), Anchor TS client (`@anchor-lang/core`) with the generated IDL
- **Data:** no database; all state is read from the chain. Receipts and quotes are stored as URLs (`receipt_uri`, `quote_uri`)
- **Tests:** Anchor + Mocha/Chai (TypeScript) against a local validator
- **Hosting:** Vercel

---

## Run locally

### Prerequisites

- Rust (stable), Solana CLI (Agave), **Anchor 1.2.2** via `avm` (`avm install 1.2.2 && avm use 1.2.2`), Node 20+
- On Windows, use WSL2 (Ubuntu)
- A devnet wallet with some SOL (`solana config set --url devnet`, `solana-keygen new -o keys/dev-wallet.json`, then [faucet.solana.com](https://faucet.solana.com))

> Keypairs live in `keys/`, which is gitignored. Never commit them.

### Build and test the program

```bash
npm install
anchor build
anchor test --provider.cluster localnet --validator legacy
```

### Seed the demo building (devnet)

```bash
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com \
ANCHOR_WALLET=keys/dev-wallet.json \
npx ts-node scripts/seed.ts
```

Optional: `DEMO_RESIDENT_WALLET=<your Phantom address>` makes you the owner of *Apto 3B* (an unpaid unit), so you can pay its fee and vote from the UI.

The seed is idempotent (safe to re-run) and creates: the mock USDC mint, 6 resident wallets with USDC and a little SOL (keypairs in `keys/demo/`), **"Residencias Los Samanes"** (quorum 50%, reserve 10%, petty cash $50), 6 units *Apto 1A … 3B*, 4 budget categories (Vigilancia $400, Limpieza $200, Ascensor $150, Electricidad áreas comunes $120), 4 of 6 fees paid (2 *morosos*), 3 budget expenses + 1 petty-cash expense with sample receipts, an initial $1,200 reserve fund, and the open proposal **"Reparar bomba de agua" ($300 from the reserve)** with 2 yes votes. Public addresses are written to `scripts/demo-<cluster>.json`.

### Frontend

```bash
cd app
cp .env.example .env.local   # then edit
npm install
npm run dev                  # http://localhost:3000
```

| Variable | Meaning |
|---|---|
| `NEXT_PUBLIC_RPC_URL` | RPC endpoint (default `https://api.devnet.solana.com`) |
| `NEXT_PUBLIC_USE_MOCK` | `false` = read the chain; anything else = in-memory demo data |
| `NEXT_PUBLIC_PROGRAM_ID` | `HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym` |
| `NEXT_PUBLIC_COMMUNITY_ADDRESS` | Community address printed by the seed script |
| `NEXT_PUBLIC_PERIOD_ONE_YEAR` / `NEXT_PUBLIC_PERIOD_ONE_MONTH` | Calendar month of period 1 (the program stores only a period index) |

---

## Repo structure

```
programs/cuentas-claras/src/   Anchor program
  lib.rs                       entrypoints (15 instructions)
  state.rs                     accounts (Community, Unit, BudgetCategory, Expense, Proposal, VoteRecord)
  error.rs                     custom errors
  utils.rs                     bps math, PDA-signed vault transfer
  instructions/*.rs            one file per instruction
tests/cuentas-claras.ts        29 Anchor tests
scripts/seed.ts                demo building on devnet
app/                           Next.js frontend
  src/app/                     routes: / (Recibo), /vecino, /admin
  src/components/              views and UI
  src/lib/                     data access, error messages, formatting
  public/receipts/             sample invoices and quote
Anchor.toml
```

---

## Roadmap

- **Recurring auto-payments** of fees and fixed contracts (needs an off-chain crank / scheduler)
- **Fiat on-ramp / Pago Móvil** so residents can pay in bolívares
- **Coco Wallet mini app** for residents
- **Milestone-based vendor payments** for large repairs
- **Municipalities and other communities** (schools, cooperatives, neighborhood associations)
- **Multi-building dashboard** for professional administrators (the program already supports many communities)

---

Built solo by **Brayan** (Maracaibo, Venezuela) for the **Dev3pack Solana Hackathon** (Nov 2026).

License: MIT.
