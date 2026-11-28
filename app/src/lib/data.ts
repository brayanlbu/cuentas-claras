/**
 * Single data-access module for the whole UI.
 *
 * Today every function serves the in-memory mock from ./mock.ts (USE_MOCK = true by default).
 * Each place where the Anchor client (`@anchor-lang/core` + the generated IDL) must plug in
 * is marked with `// TODO(chain):`. Components never talk to the chain directly.
 *
 * Amounts are numbers in USDC base units (6 decimals). See ./types.ts for conventions.
 */
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import type { Connection } from "@solana/web3.js";
import * as chain from "./chain";
import { USE_MOCK } from "./config";
import { programError } from "./errors";
import { computeFee } from "./format";
import { mockKey } from "./mockKeys";
import { buildMockState, MOCK_ADMIN, type MockState } from "./mock";
import type {
  Address,
  BudgetProposal,
  CommunitySnapshot,
  FeePayment,
  Proposal,
  ProposalSource,
  TxResult,
  Unit,
} from "./types";

/** What every write action receives. Build it in components with useAnchorWallet() + useConnection(). */
export interface ActionContext {
  wallet: AnchorWallet | undefined;
  connection: Connection;
}

// ---------------------------------------------------------------------------
// Mock plumbing
// ---------------------------------------------------------------------------

let state: MockState | null = null;
function db(): MockState {
  if (!state) state = buildMockState();
  return state;
}
const delay = (ms = 450) => new Promise((r) => setTimeout(r, ms));
let sigCounter = 0;
function fakeSignature(): string {
  // Looks like a base58 tx signature (two concatenated fake keys). Not a real tx.
  sigCounter++;
  return mockKey(5000 + sigCounter) + mockKey(9000 + sigCounter).slice(0, 44);
}

const listeners = new Set<() => void>();
/** Subscribe to "data changed" notifications (fired after every successful action). Returns unsubscribe. */
export function onDataChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function changed() {
  listeners.forEach((cb) => cb());
}

/** Runs an on-chain write and notifies listeners so views reload. */
async function chainWrite(fn: () => Promise<TxResult>): Promise<TxResult> {
  const res = await fn();
  chain.invalidateCache();
  changed();
  return res;
}

/** Mock only: the admin wallet of the demo community (used by the "modo demo" buttons). */
export const DEMO_ADMIN = MOCK_ADMIN;

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/**
 * Everything for the "Recibo del mes" screen. `period` defaults to community.currentPeriod.
 * Category spending and petty cash for the period are derived from Expense accounts
 * (on-chain `spent_this_period` only exists for the current period).
 */
export async function getCommunitySnapshot(period?: number): Promise<CommunitySnapshot> {
  if (!USE_MOCK) return chain.getCommunitySnapshot(period);
  // TODO(chain): program.account.community.fetch(COMMUNITY_ADDRESS);
  //   units      = program.account.unit.all([{ memcmp: { offset: 8, bytes: COMMUNITY_ADDRESS } }]);
  //   categories = program.account.budgetCategory.all(<same filter>);
  //   expenses   = program.account.expense.all(<same filter>);   (filter by period client-side)
  //   proposals  = program.account.proposal.all(<same filter>);
  //   balances   = connection.getTokenAccountBalance(operatingVault / reserveVault).
  await delay(250);
  const s = db();
  const p = Math.min(Math.max(period ?? s.community.currentPeriod, 1), s.community.currentPeriod);
  const expenses = s.expenses.filter((e) => e.period === p).sort((a, b) => b.timestamp - a.timestamp);
  return structuredClone({
    community: s.community,
    period: p,
    units: s.units,
    categories: s.categories.map((c) => ({
      ...c,
      spentInPeriod: expenses.filter((e) => e.category === c.address).reduce((sum, e) => sum + e.amount, 0),
    })),
    pettyCashSpentInPeriod: expenses.filter((e) => e.kind === "PettyCash").reduce((sum, e) => sum + e.amount, 0),
    expenses,
    proposals: [...s.proposals].reverse(),
    budgetProposals: [...s.budgetProposals].reverse(),
  });
}

/** The unit owned by `owner` (wallet address), or null. */
export async function getUnitByOwner(owner: Address): Promise<Unit | null> {
  if (!USE_MOCK) return chain.getUnitByOwner(owner);
  // TODO(chain): program.account.unit.all([community filter, { memcmp: { offset: 8 + 32, bytes: owner } }]).
  await delay(150);
  return structuredClone(db().units.find((u) => u.owner === owner) ?? null);
}

/** Mock/demo helper: all units, for the "ver como vecino (demo)" picker. */
export async function getUnits(): Promise<Unit[]> {
  if (!USE_MOCK) return chain.getUnits();
  return structuredClone(db().units);
}

/** proposalAddress -> approve, for proposals this unit already voted on. */
export async function getUnitVotes(unit: Address): Promise<Record<Address, boolean>> {
  if (!USE_MOCK) return chain.getUnitVotes(unit);
  // TODO(chain): for each proposal, derive VoteRecord PDA ["vote", proposal, unit] and
  //   connection.getMultipleAccountsInfo(...). (Only existence is stored unless the program saves `approve`.)
  await delay(100);
  const out: Record<Address, boolean> = {};
  for (const [proposal, votes] of Object.entries(db().votes)) {
    if (unit in votes) out[proposal] = votes[unit];
  }
  return out;
}

/**
 * Payment history of a unit. Derived from `lastPaidPeriod` (periods 1..lastPaidPeriod shown as paid),
 * which is an approximation — exact history would need tx history (getSignaturesForAddress on the unit PDA).
 */
export async function getUnitPaymentHistory(unit: Address): Promise<FeePayment[]> {
  if (!USE_MOCK) {
    const [community, units] = await Promise.all([chain.getCommunity(), chain.getUnits()]);
    const u = units.find((x) => x.address === unit);
    if (!u) return [];
    const fee = computeFee(community, u);
    const out: FeePayment[] = [];
    for (let p = u.lastPaidPeriod; p >= 1; p--) out.push({ period: p, base: fee.base, reserve: fee.reserve, signature: null });
    return out;
  }
  // TODO(chain): optionally parse getSignaturesForAddress(unitPda) to attach real signatures.
  await delay(100);
  const s = db();
  const u = s.units.find((x) => x.address === unit);
  if (!u) return [];
  const fee = computeFee(s.community, u);
  const out: FeePayment[] = [];
  for (let p = u.lastPaidPeriod; p >= 1; p--) out.push({ period: p, base: fee.base, reserve: fee.reserve, signature: null });
  return out;
}

// ---------------------------------------------------------------------------
// Writes (each returns the tx signature). Mock versions enforce the same rules as the program
// and throw Anchor-shaped errors, so friendlyError() works the same in demo and on-chain.
// ---------------------------------------------------------------------------

function requireWallet(ctx: ActionContext, mockSigner?: Address): Address {
  // In mock mode the demo pickers pass `mockSigner`; on-chain the connected wallet signs.
  const signer = mockSigner ?? ctx.wallet?.publicKey.toBase58();
  if (!signer) throw new Error("WalletNotConnected");
  return signer;
}
function requireAdmin(ctx: ActionContext, mockSigner?: Address) {
  if (requireWallet(ctx, mockSigner) !== db().community.admin) throw programError("Unauthorized");
}
async function done(): Promise<TxResult> {
  await delay();
  changed();
  return { signature: fakeSignature() };
}

/** pay_fee: unit owner pays base -> operating vault and reserve -> reserve vault. */
export async function payFee(ctx: ActionContext, unit: Address, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.payFee(ctx, unit));
  // TODO(chain): program.methods.payFee().accounts({ community, unit, owner, ownerToken (ATA), operatingVault, reserveVault, ... }).rpc();
  requireWallet(ctx, mockSigner);
  await delay();
  const s = db();
  const u = s.units.find((x) => x.address === unit)!;
  if (u.lastPaidPeriod === s.community.currentPeriod) throw programError("AlreadyPaidThisPeriod");
  const fee = computeFee(s.community, u);
  u.lastPaidPeriod = s.community.currentPeriod;
  s.community.operatingBalance += fee.base;
  s.community.reserveBalance += fee.reserve;
  return done();
}

/** vote: one vote per unit (VoteRecord PDA), only before the deadline. */
export async function vote(ctx: ActionContext, proposal: Address, unit: Address, approve: boolean, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.vote(ctx, proposal, unit, approve));
  // TODO(chain): program.methods.vote(approve).accounts({ community, proposal, unit, owner, voteRecord }).rpc();
  requireWallet(ctx, mockSigner);
  await delay();
  const s = db();
  const pr = s.proposals.find((x) => x.address === proposal)!;
  if (pr.executed || Date.now() / 1000 > pr.deadline) throw programError("VotingClosed");
  s.votes[proposal] ??= {};
  if (unit in s.votes[proposal]) throw programError("AlreadyVoted");
  s.votes[proposal][unit] = approve;
  if (approve) pr.yesVotes++;
  else pr.noVotes++;
  return done();
}

export interface AddUnitInput {
  label: string;
  owner: Address;
  aliquotBps: number;
}
export async function addUnit(ctx: ActionContext, input: AddUnitInput, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.addUnit(ctx, input));
  // TODO(chain): program.methods.addUnit(label, new PublicKey(owner), aliquotBps).accounts({ community, admin, unit }).rpc();
  requireAdmin(ctx, mockSigner);
  const s = db();
  if (s.community.totalAliquotBps + input.aliquotBps > 10000) throw programError("AliquotOverflow");
  s.community.totalAliquotBps += input.aliquotBps;
  s.units.push({
    address: mockKey(200 + s.units.length),
    community: s.community.address,
    owner: input.owner,
    label: input.label,
    aliquotBps: input.aliquotBps,
    lastPaidPeriod: 0,
  });
  s.community.unitCount++;
  return done();
}

export interface SetCategoryInput {
  name: string;
  monthlyCap: number;
}
/** Mock: sets a category cap (creating it if new) and keeps community.monthlyBudget in sync. */
function applyCategoryCap(name: string, monthlyCap: number) {
  const s = db();
  const existing = s.categories.find((c) => c.name === name);
  if (existing) {
    s.community.monthlyBudget += monthlyCap - existing.monthlyCap;
    existing.monthlyCap = monthlyCap;
  } else {
    s.categories.push({ address: mockKey(300 + s.categories.length), name, monthlyCap, spentThisPeriod: 0, period: s.community.currentPeriod });
    s.community.monthlyBudget += monthlyCap;
    s.community.categoryCount++;
  }
}

/**
 * Creates the category or updates its cap (PDA by name). Only allowed while the community has
 * no units (initial setup); afterwards it fails with BudgetChangeRequiresVote -> use createBudgetProposal.
 */
export async function setBudgetCategory(ctx: ActionContext, input: SetCategoryInput, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.setBudgetCategory(ctx, input));
  // TODO(chain): program.methods.setBudgetCategory(name, new BN(monthlyCap)).accounts({ community, admin, category }).rpc();
  requireAdmin(ctx, mockSigner);
  if (db().community.unitCount > 0) throw programError("BudgetChangeRequiresVote");
  applyCategoryCap(input.name, input.monthlyCap);
  return done();
}

export interface SpendInput {
  vendor: Address;
  amount: number;
  description: string;
  receiptUri: string;
}
function checkSpend(input: SpendInput) {
  if (!input.receiptUri.trim()) throw programError("ReceiptRequired");
  if (!(input.amount > 0)) throw programError("InvalidAmount");
  if (input.amount > db().community.operatingBalance) throw programError("InsufficientVaultFunds");
}
function recordExpense(kind: "Budget" | "PettyCash" | "Extraordinary", category: Address | null, input: SpendInput) {
  const s = db();
  s.expenses.push({
    address: mockKey(1000 + s.community.expenseCount),
    index: s.community.expenseCount,
    kind,
    category,
    vendor: input.vendor,
    amount: input.amount,
    description: input.description,
    receiptUri: input.receiptUri,
    period: s.community.currentPeriod,
    timestamp: Math.floor(Date.now() / 1000),
  });
  s.community.expenseCount++;
}

/** spend_from_budget: pays the vendor from the operating vault, fails with BudgetCapExceeded over cap. */
export async function spendFromBudget(ctx: ActionContext, category: Address, input: SpendInput, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.spendFromBudget(ctx, category, input));
  // TODO(chain): program.methods.spendFromBudget(new BN(amount), description, receiptUri)
  //   .accounts({ community, admin, category, operatingVault, vendor, vendorToken (vendor ATA), expense }).rpc();
  requireAdmin(ctx, mockSigner);
  await delay();
  const s = db();
  const c = s.categories.find((x) => x.address === category)!;
  if (c.period !== s.community.currentPeriod) {
    c.period = s.community.currentPeriod;
    c.spentThisPeriod = 0;
  }
  if (!input.receiptUri.trim()) throw programError("ReceiptRequired");
  if (c.spentThisPeriod + input.amount > c.monthlyCap) throw programError("BudgetCapExceeded");
  checkSpend(input);
  c.spentThisPeriod += input.amount;
  s.community.operatingBalance -= input.amount;
  recordExpense("Budget", c.address, input);
  return done();
}

/** spend_petty_cash: fails with PettyCashCapExceeded over the per-period limit. */
export async function spendPettyCash(ctx: ActionContext, input: SpendInput, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.spendPettyCash(ctx, input));
  // TODO(chain): program.methods.spendPettyCash(new BN(amount), description, receiptUri)
  //   .accounts({ community, admin, operatingVault, vendor, vendorToken, expense }).rpc();
  requireAdmin(ctx, mockSigner);
  await delay();
  const s = db();
  if (!input.receiptUri.trim()) throw programError("ReceiptRequired");
  if (s.community.pettyCashSpent + input.amount > s.community.pettyCashCap) throw programError("PettyCashCapExceeded");
  checkSpend(input);
  s.community.pettyCashSpent += input.amount;
  s.community.operatingBalance -= input.amount;
  recordExpense("PettyCash", null, input);
  return done();
}

export interface CreateProposalInput {
  description: string;
  amount: number;
  vendor: Address;
  quoteUri: string;
  /** unix seconds */
  deadline: number;
  source: ProposalSource;
}
export async function createProposal(ctx: ActionContext, input: CreateProposalInput, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.createProposal(ctx, input));
  // TODO(chain): program.methods.createProposal(description, new BN(amount), vendor, quoteUri, new BN(deadline),
  //   source === "Operating" ? { operating: {} } : { reserve: {} }).accounts({ community, admin, proposal }).rpc();
  requireAdmin(ctx, mockSigner);
  if (input.deadline <= Date.now() / 1000) throw programError("InvalidDeadline");
  const s = db();
  s.proposals.push({ address: mockKey(400 + s.community.proposalCount), index: s.community.proposalCount, ...input, yesVotes: 0, noVotes: 0, executed: false });
  s.community.proposalCount++;
  return done();
}

/** Mirrors execute_proposal's approval rule (quorum + majority after deadline, or absolute majority). Also used for budget proposals. */
export function isProposalApproved(p: Pick<Proposal, "yesVotes" | "noVotes" | "deadline">, unitCount: number, quorumBps: number, nowSeconds: number): boolean {
  const quorum = Math.ceil((unitCount * quorumBps) / 10000);
  const byQuorum = p.yesVotes + p.noVotes >= quorum && p.yesVotes > p.noVotes && nowSeconds > p.deadline;
  const byAbsolute = p.yesVotes > unitCount / 2;
  return byQuorum || byAbsolute;
}

/** execute_proposal: anyone can call; pays the vendor directly from the chosen vault. */
export async function executeProposal(ctx: ActionContext, proposal: Address, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.executeProposal(ctx, proposal));
  // TODO(chain): program.methods.executeProposal().accounts({ community, proposal, sourceVault, vendor, vendorToken, expense, payer }).rpc();
  requireWallet(ctx, mockSigner);
  await delay();
  const s = db();
  const pr = s.proposals.find((x) => x.address === proposal)!;
  if (pr.executed) throw programError("ProposalAlreadyExecuted");
  if (!isProposalApproved(pr, s.community.unitCount, s.community.quorumBps, Date.now() / 1000)) throw programError("ProposalNotApproved");
  const balance = pr.source === "Reserve" ? s.community.reserveBalance : s.community.operatingBalance;
  if (pr.amount > balance) throw programError("InsufficientVaultFunds");
  if (pr.source === "Reserve") s.community.reserveBalance -= pr.amount;
  else s.community.operatingBalance -= pr.amount;
  pr.executed = true;
  recordExpense("Extraordinary", null, { vendor: pr.vendor, amount: pr.amount, description: pr.description, receiptUri: pr.quoteUri });
  return done();
}

export interface CreateBudgetProposalInput {
  /** Category to create/update (ignored when isPettyCash). */
  categoryName: string;
  isPettyCash: boolean;
  /** New monthly cap, base units. */
  newCap: number;
  /** unix seconds */
  deadline: number;
}
/** create_budget_proposal: admin proposes a new category cap / new category / new petty cash cap. */
export async function createBudgetProposal(ctx: ActionContext, input: CreateBudgetProposalInput, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.createBudgetProposal(ctx, input));
  requireAdmin(ctx, mockSigner);
  const name = input.isPettyCash ? "" : input.categoryName.trim();
  if (!input.isPettyCash && (!name || name.length > 32)) throw programError("InvalidText");
  if (input.deadline <= Date.now() / 1000) throw programError("InvalidDeadline");
  const s = db();
  const oldCap = input.isPettyCash ? s.community.pettyCashCap : (s.categories.find((c) => c.name === name)?.monthlyCap ?? 0);
  const bp: BudgetProposal = {
    address: mockKey(400 + s.community.proposalCount),
    index: s.community.proposalCount,
    categoryName: name,
    isPettyCash: input.isPettyCash,
    newCap: input.newCap,
    oldCap,
    yesVotes: 0,
    noVotes: 0,
    deadline: input.deadline,
    executed: false,
  };
  s.budgetProposals.push(bp);
  s.community.proposalCount++;
  return done();
}

/** vote_budget: one vote per unit (VoteRecord PDA ["vote", budgetProposal, unit]), only before the deadline. */
export async function voteBudget(ctx: ActionContext, budgetProposal: Address, unit: Address, approve: boolean, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.voteBudget(ctx, budgetProposal, unit, approve));
  requireWallet(ctx, mockSigner);
  await delay();
  const s = db();
  const bp = s.budgetProposals.find((x) => x.address === budgetProposal)!;
  s.votes[budgetProposal] ??= {};
  if (unit in s.votes[budgetProposal]) throw programError("AlreadyVoted");
  if (bp.executed || Date.now() / 1000 > bp.deadline) throw programError("VotingClosed");
  s.votes[budgetProposal][unit] = approve;
  if (approve) bp.yesVotes++;
  else bp.noVotes++;
  return done();
}

/** execute_budget_proposal / execute_petty_cash_proposal: anyone can apply an approved budget change. */
export async function executeBudgetProposal(ctx: ActionContext, budgetProposal: Address, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.executeBudgetProposal(ctx, budgetProposal));
  requireWallet(ctx, mockSigner);
  await delay();
  const s = db();
  const bp = s.budgetProposals.find((x) => x.address === budgetProposal)!;
  if (bp.executed) throw programError("ProposalAlreadyExecuted");
  if (!isProposalApproved(bp, s.community.unitCount, s.community.quorumBps, Date.now() / 1000)) throw programError("ProposalNotApproved");
  if (bp.isPettyCash) s.community.pettyCashCap = bp.newCap;
  else applyCategoryCap(bp.categoryName, bp.newCap);
  bp.executed = true;
  return done();
}

/** advance_period: current_period += 1 and petty cash resets. */
export async function advancePeriod(ctx: ActionContext, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.advancePeriod(ctx));
  // TODO(chain): program.methods.advancePeriod().accounts({ community, admin }).rpc();
  requireAdmin(ctx, mockSigner);
  const s = db();
  s.community.currentPeriod++;
  s.community.pettyCashSpent = 0;
  return done();
}

/** Rent deposit locked by each vote (VoteRecord account), refunded by closeVoteRecord. */
export const VOTE_DEPOSIT_SOL = 0.00102;

/** close_vote_record: once a proposal is executed or past its deadline, refunds the vote deposit to the unit owner. */
export async function closeVoteRecord(ctx: ActionContext, proposal: Address, unit: Address, mockSigner?: Address): Promise<TxResult> {
  if (!USE_MOCK) return chainWrite(() => chain.closeVoteRecord(ctx, proposal, unit));
  requireWallet(ctx, mockSigner);
  await delay();
  const s = db();
  const p = s.proposals.find((x) => x.address === proposal) ?? s.budgetProposals.find((x) => x.address === proposal);
  if (!p || !(p.executed || Date.now() / 1000 > p.deadline)) throw programError("VotingStillOpen");
  if (!(unit in (s.votes[proposal] ?? {}))) throw programError("Unauthorized");
  delete s.votes[proposal][unit];
  return done();
}
