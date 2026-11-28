/**
 * On-chain implementation of the data layer (used when NEXT_PUBLIC_USE_MOCK=false).
 * Reads all state from the `cuentas_claras` program accounts; writes send
 * transactions signed by the connected wallet. Same signatures as data.ts.
 */
import { AnchorProvider, BN, Program } from "@anchor-lang/core";
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import { Connection, PublicKey, type TransactionInstruction } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import idl from "../idl/cuentas_claras.json";
import type { CuentasClaras } from "../idl/cuentas_claras";
import { COMMUNITY_ADDRESS, RPC_URL } from "./config";
import type {
  Address,
  BudgetCategory,
  BudgetProposal,
  Community,
  CommunitySnapshot,
  Expense,
  ExpenseKind,
  Proposal,
  ProposalSource,
  TxResult,
  Unit,
} from "./types";

export interface ChainContext {
  wallet: AnchorWallet | undefined;
  connection: Connection;
}

// ---------------------------------------------------------------------------
// Program / PDA helpers
// ---------------------------------------------------------------------------

/** Read-only wallet so the public Recibo page works without connecting Phantom. */
const READONLY_WALLET = {
  publicKey: PublicKey.default,
  signTransaction: async () => {
    throw new Error("WalletNotConnected");
  },
  signAllTransactions: async () => {
    throw new Error("WalletNotConnected");
  },
} as unknown as AnchorWallet;

let readConnection: Connection | null = null;
function programFor(wallet?: AnchorWallet, connection?: Connection): Program<CuentasClaras> {
  readConnection ??= new Connection(RPC_URL, "confirmed");
  const provider = new AnchorProvider(connection ?? readConnection, wallet ?? READONLY_WALLET, {
    commitment: "confirmed",
  });
  return new Program<CuentasClaras>(idl as CuentasClaras, provider);
}

function communityKey(): PublicKey {
  if (!COMMUNITY_ADDRESS) throw new Error("NEXT_PUBLIC_COMMUNITY_ADDRESS is not set");
  return new PublicKey(COMMUNITY_ADDRESS);
}

const pda = (seeds: (Buffer | Uint8Array)[]) =>
  PublicKey.findProgramAddressSync(seeds, new PublicKey(idl.address))[0];
const le = (n: number, bytes: number) => new BN(n).toArrayLike(Buffer, "le", bytes);

const expensePda = (community: PublicKey, index: number) =>
  pda([Buffer.from("expense"), community.toBuffer(), le(index, 8)]);
const proposalPda = (community: PublicKey, index: number) =>
  pda([Buffer.from("proposal"), community.toBuffer(), le(index, 4)]);
const budgetProposalPda = (community: PublicKey, index: number) =>
  pda([Buffer.from("budget_proposal"), community.toBuffer(), le(index, 4)]);
const unitPda = (community: PublicKey, label: string) =>
  pda([Buffer.from("unit"), community.toBuffer(), Buffer.from(label)]);
const categoryPda = (community: PublicKey, name: string) =>
  pda([Buffer.from("category"), community.toBuffer(), Buffer.from(name)]);
const votePda = (proposal: PublicKey, unit: PublicKey) =>
  pda([Buffer.from("vote"), proposal.toBuffer(), unit.toBuffer()]);

/** All program accounts of a type belonging to the community (first field after the discriminator). */
const byCommunity = (community: PublicKey) => [
  { memcmp: { offset: 8, bytes: community.toBase58() } },
];

// ---------------------------------------------------------------------------
// Account -> UI type mappers
// ---------------------------------------------------------------------------

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const num = (v: BN | number) => (typeof v === "number" ? v : v.toNumber());
const enumKey = (v: Raw) => Object.keys(v)[0];

function toCommunity(address: PublicKey, a: Raw, operatingBalance: number, reserveBalance: number): Community {
  return {
    address: address.toBase58(),
    admin: a.admin.toBase58(),
    name: a.name,
    mint: a.mint.toBase58(),
    operatingVault: a.operatingVault.toBase58(),
    reserveVault: a.reserveVault.toBase58(),
    quorumBps: a.quorumBps,
    reserveBps: a.reserveBps,
    pettyCashCap: num(a.pettyCashCap),
    pettyCashSpent: num(a.pettyCashSpent),
    currentPeriod: a.currentPeriod,
    unitCount: a.unitCount,
    categoryCount: a.categoryCount,
    proposalCount: a.proposalCount,
    expenseCount: num(a.expenseCount),
    monthlyBudget: num(a.monthlyBudget),
    totalAliquotBps: a.totalAliquotBps,
    operatingBalance,
    reserveBalance,
  };
}

const toUnit = (address: PublicKey, a: Raw): Unit => ({
  address: address.toBase58(),
  community: a.community.toBase58(),
  owner: a.owner.toBase58(),
  label: a.label,
  aliquotBps: a.aliquotBps,
  lastPaidPeriod: a.lastPaidPeriod,
});

const toCategory = (address: PublicKey, a: Raw): BudgetCategory => ({
  address: address.toBase58(),
  name: a.name,
  monthlyCap: num(a.monthlyCap),
  spentThisPeriod: num(a.spentThisPeriod),
  period: a.period,
});

const EXPENSE_KINDS: Record<string, ExpenseKind> = {
  budget: "Budget",
  pettyCash: "PettyCash",
  extraordinary: "Extraordinary",
};
const toExpense = (address: PublicKey, a: Raw): Expense => ({
  address: address.toBase58(),
  kind: EXPENSE_KINDS[enumKey(a.kind)],
  category: a.category ? a.category.toBase58() : null,
  vendor: a.vendor.toBase58(),
  amount: num(a.amount),
  description: a.description,
  receiptUri: a.receiptUri,
  period: a.period,
  timestamp: num(a.timestamp),
  index: num(a.index),
});

const toProposal = (address: PublicKey, a: Raw): Proposal => ({
  address: address.toBase58(),
  description: a.description,
  amount: num(a.amount),
  vendor: a.vendor.toBase58(),
  quoteUri: a.quoteUri,
  source: enumKey(a.source) === "reserve" ? "Reserve" : "Operating",
  yesVotes: a.yesVotes,
  noVotes: a.noVotes,
  deadline: num(a.deadline),
  executed: a.executed,
  index: a.index,
});

const toBudgetProposal = (address: PublicKey, a: Raw): BudgetProposal => ({
  address: address.toBase58(),
  categoryName: a.categoryName,
  isPettyCash: a.isPettyCash,
  newCap: num(a.newCap),
  oldCap: num(a.oldCap),
  yesVotes: a.yesVotes,
  noVotes: a.noVotes,
  deadline: num(a.deadline),
  executed: a.executed,
  index: a.index,
});

async function tokenBalance(connection: Connection, account: PublicKey): Promise<number> {
  const b = await connection.getTokenAccountBalance(account);
  return Number(b.value.amount);
}

// ---------------------------------------------------------------------------
// One query for the whole building (public devnet RPC rate-limits heavy calls)
// ---------------------------------------------------------------------------

/** Retries a read when the RPC answers 429 (rate limit), with backoff. */
async function withRetry<T>(fn: () => Promise<T>, tries = 5): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const msg = String((err as Error)?.message ?? err);
      if (i >= tries - 1 || !/429|Too many requests/i.test(msg)) throw err;
      await new Promise((r) => setTimeout(r, 600 * 2 ** i));
    }
  }
}

type Decoded = { publicKey: PublicKey; account: Raw };
interface CommunityAccounts {
  units: Decoded[];
  categories: Decoded[];
  expenses: Decoded[];
  proposals: Decoded[];
  budgetProposals: Decoded[];
}
const ACCOUNT_GROUPS: Record<string, keyof CommunityAccounts> = {
  Unit: "units",
  BudgetCategory: "categories",
  Expense: "expenses",
  Proposal: "proposals",
  BudgetProposal: "budgetProposals",
};

let cache: { at: number; data: Promise<CommunityAccounts> } | null = null;

/**
 * Every Unit, BudgetCategory, Expense, Proposal and BudgetProposal of the
 * community in a single getProgramAccounts call (they all store `community`
 * right after the discriminator), decoded by discriminator. Cached for a few
 * seconds and shared between concurrent callers.
 */
function communityAccounts(program: Program<CuentasClaras>, fresh = false): Promise<CommunityAccounts> {
  if (!fresh && cache && Date.now() - cache.at < 4000) return cache.data;
  const data = withRetry(async () => {
    const raw = await program.provider.connection.getProgramAccounts(program.programId, {
      filters: byCommunity(communityKey()),
    });
    const out: CommunityAccounts = { units: [], categories: [], expenses: [], proposals: [], budgetProposals: [] };
    for (const { pubkey, account } of raw) {
      const disc = account.data.subarray(0, 8);
      const def = idl.accounts.find((a) => Buffer.from(a.discriminator).equals(disc));
      const group = def && ACCOUNT_GROUPS[def.name];
      if (!def || !group) continue;
      // The TS coder keys accounts by camelCase name ("Unit" -> "unit").
      const coderName = def.name[0].toLowerCase() + def.name.slice(1);
      out[group].push({ publicKey: pubkey, account: program.coder.accounts.decode(coderName, account.data) });
    }
    return out;
  });
  cache = { at: Date.now(), data };
  data.catch(() => (cache = null));
  return data;
}

/** Call after a write so the next read sees the new state. */
export function invalidateCache() {
  cache = null;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

async function fetchCommunity(program: Program<CuentasClaras>): Promise<Community> {
  const key = communityKey();
  const a = await program.account.community.fetch(key);
  const conn = program.provider.connection;
  const [op, res] = await withRetry(() =>
    Promise.all([tokenBalance(conn, a.operatingVault), tokenBalance(conn, a.reserveVault)])
  );
  return toCommunity(key, a, op, res);
}

export async function getCommunitySnapshot(period?: number): Promise<CommunitySnapshot> {
  const program = programFor();
  const key = communityKey();
  const [community, { units, categories, expenses, proposals, budgetProposals }] = await Promise.all([
    withRetry(() => fetchCommunity(program)),
    communityAccounts(program),
  ]);
  const p = Math.min(Math.max(period ?? community.currentPeriod, 1), community.currentPeriod);
  const periodExpenses = expenses
    .map((e) => toExpense(e.publicKey, e.account))
    .filter((e) => e.period === p)
    .sort((a, b) => b.timestamp - a.timestamp || b.index - a.index);
  return {
    community,
    period: p,
    units: units.map((u) => toUnit(u.publicKey, u.account)).sort((a, b) => a.label.localeCompare(b.label)),
    categories: categories
      .map((c) => toCategory(c.publicKey, c.account))
      .sort((a, b) => b.monthlyCap - a.monthlyCap)
      .map((c) => ({
        ...c,
        spentInPeriod: periodExpenses
          .filter((e) => e.category === c.address)
          .reduce((sum, e) => sum + e.amount, 0),
      })),
    pettyCashSpentInPeriod: periodExpenses
      .filter((e) => e.kind === "PettyCash")
      .reduce((sum, e) => sum + e.amount, 0),
    expenses: periodExpenses,
    proposals: proposals.map((x) => toProposal(x.publicKey, x.account)).sort((a, b) => b.index - a.index),
    budgetProposals: budgetProposals
      .map((x) => toBudgetProposal(x.publicKey, x.account))
      .sort((a, b) => b.index - a.index),
  };
}

export async function getUnits(): Promise<Unit[]> {
  const program = programFor();
  const { units } = await communityAccounts(program);
  return units.map((u) => toUnit(u.publicKey, u.account)).sort((a, b) => a.label.localeCompare(b.label));
}

export async function getUnitByOwner(owner: Address): Promise<Unit | null> {
  const { units } = await communityAccounts(programFor());
  const mine = units.find((u) => u.account.owner.toBase58() === owner);
  return mine ? toUnit(mine.publicKey, mine.account) : null;
}

export async function getUnitVotes(unit: Address): Promise<Record<Address, boolean>> {
  const program = programFor();
  // Payment and budget proposals use the same VoteRecord PDA scheme ["vote", proposal, unit].
  const { proposals, budgetProposals } = await communityAccounts(program);
  const keys = [...proposals, ...budgetProposals].map((p) => p.publicKey);
  const unitKey = new PublicKey(unit);
  const records = keys.length
    ? await withRetry(() => program.account.voteRecord.fetchMultiple(keys.map((k) => votePda(k, unitKey))))
    : [];
  const out: Record<Address, boolean> = {};
  records.forEach((r, i) => {
    if (r) out[keys[i].toBase58()] = r.approve;
  });
  return out;
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

function writer(ctx: ChainContext) {
  if (!ctx.wallet) throw new Error("WalletNotConnected");
  return { program: programFor(ctx.wallet, ctx.connection), signer: ctx.wallet.publicKey };
}

/** Creates the vendor's USDC account if needed (paid by the signer) and returns it. */
function vendorAta(payer: PublicKey, vendor: PublicKey, mint: PublicKey) {
  const ata = getAssociatedTokenAddressSync(mint, vendor, true);
  const ix: TransactionInstruction = createAssociatedTokenAccountIdempotentInstruction(payer, ata, vendor, mint);
  return { ata, ix };
}

async function communityAccount(program: Program<CuentasClaras>) {
  const key = communityKey();
  return { key, c: await program.account.community.fetch(key) };
}

export async function payFee(ctx: ChainContext, unit: Address): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const { key, c } = await communityAccount(program);
  const signature = await program.methods
    .payFee()
    .accountsPartial({
      owner: signer,
      community: key,
      unit: new PublicKey(unit),
      mint: c.mint,
      ownerToken: getAssociatedTokenAddressSync(c.mint, signer),
      operatingVault: c.operatingVault,
      reserveVault: c.reserveVault,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc();
  return { signature };
}

export async function vote(ctx: ChainContext, proposal: Address, unit: Address, approve: boolean): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const proposalKey = new PublicKey(proposal);
  const unitKey = new PublicKey(unit);
  const signature = await program.methods
    .vote(approve)
    .accountsPartial({
      owner: signer,
      community: communityKey(),
      unit: unitKey,
      proposal: proposalKey,
      voteRecord: votePda(proposalKey, unitKey),
    })
    .rpc();
  return { signature };
}

export async function addUnit(
  ctx: ChainContext,
  input: { label: string; owner: Address; aliquotBps: number }
): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const key = communityKey();
  const signature = await program.methods
    .addUnit(input.label, new PublicKey(input.owner), input.aliquotBps)
    .accountsPartial({ admin: signer, community: key, unit: unitPda(key, input.label) })
    .rpc();
  return { signature };
}

export async function setBudgetCategory(
  ctx: ChainContext,
  input: { name: string; monthlyCap: number }
): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const key = communityKey();
  const signature = await program.methods
    .setBudgetCategory(input.name, new BN(input.monthlyCap))
    .accountsPartial({ admin: signer, community: key, category: categoryPda(key, input.name) })
    .rpc();
  return { signature };
}

interface SpendInput {
  vendor: Address;
  amount: number;
  description: string;
  receiptUri: string;
}

export async function spendFromBudget(ctx: ChainContext, category: Address, input: SpendInput): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const { key, c } = await communityAccount(program);
  const { ata, ix } = vendorAta(signer, new PublicKey(input.vendor), c.mint);
  const signature = await program.methods
    .spendFromBudget(new BN(input.amount), input.description, input.receiptUri)
    .accountsPartial({
      admin: signer,
      community: key,
      category: new PublicKey(category),
      mint: c.mint,
      operatingVault: c.operatingVault,
      vendorToken: ata,
      expense: expensePda(key, c.expenseCount.toNumber()),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .preInstructions([ix])
    .rpc();
  return { signature };
}

export async function spendPettyCash(ctx: ChainContext, input: SpendInput): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const { key, c } = await communityAccount(program);
  const { ata, ix } = vendorAta(signer, new PublicKey(input.vendor), c.mint);
  const signature = await program.methods
    .spendPettyCash(new BN(input.amount), input.description, input.receiptUri)
    .accountsPartial({
      admin: signer,
      community: key,
      mint: c.mint,
      operatingVault: c.operatingVault,
      vendorToken: ata,
      expense: expensePda(key, c.expenseCount.toNumber()),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .preInstructions([ix])
    .rpc();
  return { signature };
}

export async function createProposal(
  ctx: ChainContext,
  input: { description: string; amount: number; vendor: Address; quoteUri: string; deadline: number; source: ProposalSource }
): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const { key, c } = await communityAccount(program);
  const signature = await program.methods
    .createProposal(
      input.description,
      new BN(input.amount),
      new PublicKey(input.vendor),
      input.quoteUri,
      new BN(input.deadline),
      input.source === "Reserve" ? { reserve: {} } : { operating: {} }
    )
    .accountsPartial({ admin: signer, community: key, proposal: proposalPda(key, c.proposalCount) })
    .rpc();
  return { signature };
}

export async function executeProposal(ctx: ChainContext, proposal: Address): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const { key, c } = await communityAccount(program);
  const proposalKey = new PublicKey(proposal);
  const p = await program.account.proposal.fetch(proposalKey);
  const { ata, ix } = vendorAta(signer, p.vendor, c.mint);
  const signature = await program.methods
    .executeProposal()
    .accountsPartial({
      executor: signer,
      community: key,
      proposal: proposalKey,
      mint: c.mint,
      sourceVault: "reserve" in p.source ? c.reserveVault : c.operatingVault,
      vendorToken: ata,
      expense: expensePda(key, c.expenseCount.toNumber()),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .preInstructions([ix])
    .rpc();
  return { signature };
}

export async function createBudgetProposal(
  ctx: ChainContext,
  input: { categoryName: string; isPettyCash: boolean; newCap: number; deadline: number }
): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const { key, c } = await communityAccount(program);
  const name = input.isPettyCash ? "" : input.categoryName;
  const signature = await program.methods
    .createBudgetProposal(name, input.isPettyCash, new BN(input.newCap), new BN(input.deadline))
    .accountsPartial({
      admin: signer,
      community: key,
      category: categoryPda(key, name),
      budgetProposal: budgetProposalPda(key, c.proposalCount),
    })
    .rpc();
  return { signature };
}

export async function voteBudget(ctx: ChainContext, budgetProposal: Address, unit: Address, approve: boolean): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const proposalKey = new PublicKey(budgetProposal);
  const unitKey = new PublicKey(unit);
  const signature = await program.methods
    .voteBudget(approve)
    .accountsPartial({
      owner: signer,
      community: communityKey(),
      unit: unitKey,
      budgetProposal: proposalKey,
      voteRecord: votePda(proposalKey, unitKey),
    })
    .rpc();
  return { signature };
}

/** Applies an approved budget change (category cap or petty cash cap). Anyone can call it. */
export async function executeBudgetProposal(ctx: ChainContext, budgetProposal: Address): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const key = communityKey();
  const proposalKey = new PublicKey(budgetProposal);
  const p = await program.account.budgetProposal.fetch(proposalKey);
  const signature = p.isPettyCash
    ? await program.methods
        .executePettyCashProposal()
        .accountsPartial({ executor: signer, community: key, budgetProposal: proposalKey })
        .rpc()
    : await program.methods
        .executeBudgetProposal()
        .accountsPartial({
          executor: signer,
          community: key,
          budgetProposal: proposalKey,
          category: categoryPda(key, p.categoryName),
        })
        .rpc();
  return { signature };
}

export async function advancePeriod(ctx: ChainContext): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const signature = await program.methods
    .advancePeriod()
    .accountsPartial({ admin: signer, community: communityKey() })
    .rpc();
  return { signature };
}

export async function getCommunity(): Promise<Community> {
  return fetchCommunity(programFor());
}

/** close_vote_record: refunds the vote's rent deposit to the unit owner (voting must be over). */
export async function closeVoteRecord(ctx: ChainContext, proposal: Address, unit: Address): Promise<TxResult> {
  const { program, signer } = writer(ctx);
  const proposalKey = new PublicKey(proposal);
  const unitKey = new PublicKey(unit);
  const u = await program.account.unit.fetch(unitKey);
  const signature = await program.methods
    .closeVoteRecord()
    .accountsPartial({
      closer: signer,
      unit: unitKey,
      proposal: proposalKey,
      voteRecord: votePda(proposalKey, unitKey),
      owner: u.owner,
    })
    .rpc();
  return { signature };
}
