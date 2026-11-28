/**
 * Types mirroring the on-chain accounts of the `cuentas_claras` Anchor program.
 *
 * CONVENTIONS
 * - All addresses are base58 strings (convert with `new PublicKey(addr)` when needed).
 * - All token amounts are `number` in BASE UNITS of the mock USDC mint (6 decimals):
 *   1 USDC = 1_000_000. u64 values from Anchor (BN) must be converted with `bn.toNumber()`
 *   (safe: demo amounts are far below 2^53). Use `formatUsdc()` to display.
 * - Timestamps / deadlines are unix SECONDS (i64 on-chain).
 * - Periods are month indexes starting at 1 (`current_period` on Community).
 */

export type Address = string;

export interface Community {
  address: Address;
  admin: Address;
  name: string;
  mint: Address;
  operatingVault: Address;
  reserveVault: Address;
  quorumBps: number;
  reserveBps: number;
  pettyCashCap: number;
  pettyCashSpent: number;
  currentPeriod: number;
  unitCount: number;
  categoryCount: number;
  proposalCount: number;
  expenseCount: number;
  /** Sum of all category monthly caps. Total monthly budget = monthlyBudget + pettyCashCap. */
  monthlyBudget: number;
  /** Sum of all unit aliquots (<= 10000). */
  totalAliquotBps: number;
  /** Token balance of the operating vault (base units). Not an account field: read via getTokenAccountBalance. */
  operatingBalance: number;
  /** Token balance of the reserve vault (base units). */
  reserveBalance: number;
}

export interface Unit {
  address: Address;
  community: Address;
  owner: Address;
  label: string;
  aliquotBps: number;
  lastPaidPeriod: number;
}

export interface BudgetCategory {
  address: Address;
  name: string;
  monthlyCap: number;
  /** As stored on-chain (only meaningful when `period === community.currentPeriod`). */
  spentThisPeriod: number;
  period: number;
}

export type ExpenseKind = "Budget" | "PettyCash" | "Extraordinary";

export interface Expense {
  address: Address;
  kind: ExpenseKind;
  category: Address | null;
  vendor: Address;
  amount: number;
  description: string;
  receiptUri: string;
  period: number;
  timestamp: number;
  /** Sequential index (PDA seed: ["expense", community, index_le]). */
  index: number;
}

export type ProposalSource = "Operating" | "Reserve";

export interface Proposal {
  address: Address;
  description: string;
  amount: number;
  vendor: Address;
  quoteUri: string;
  source: ProposalSource;
  yesVotes: number;
  noVotes: number;
  deadline: number;
  executed: boolean;
  /** Sequential index (PDA seed: ["proposal", community, index_le]). */
  index: number;
}

/**
 * A budget change voted by residents (BudgetProposal account): set a category's monthly cap
 * (creating the category when oldCap is 0) or change the petty cash cap.
 * PDA: ["budget_proposal", community, index_le]. `index` shares community.proposalCount with Proposal.
 */
export interface BudgetProposal {
  address: Address;
  /** Category to create/update ("" when isPettyCash). */
  categoryName: string;
  isPettyCash: boolean;
  newCap: number;
  /** Cap when the proposal was created (0 = new category). */
  oldCap: number;
  yesVotes: number;
  noVotes: number;
  deadline: number;
  executed: boolean;
  index: number;
}

/** A category plus the amount spent in the period being viewed (derived from Expense accounts). */
export interface CategorySpend extends BudgetCategory {
  spentInPeriod: number;
}

/** Everything the "Recibo del mes" screen needs for one period. */
export interface CommunitySnapshot {
  community: Community;
  /** Period being displayed (1..community.currentPeriod). */
  period: number;
  units: Unit[];
  categories: CategorySpend[];
  /** Petty cash spent in `period` (derived from PettyCash expenses). */
  pettyCashSpentInPeriod: number;
  /** Expenses of `period`, newest first. */
  expenses: Expense[];
  /** All proposals (open and executed), newest first. */
  proposals: Proposal[];
  /** All budget change proposals (open and executed), newest first. */
  budgetProposals: BudgetProposal[];
}

export interface FeeBreakdown {
  base: number;
  reserve: number;
  total: number;
}

export interface FeePayment {
  period: number;
  base: number;
  reserve: number;
  /** Tx signature if known (null when derived only from `lastPaidPeriod`). */
  signature: string | null;
}

export interface TxResult {
  signature: string;
}
