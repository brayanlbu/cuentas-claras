/**
 * In-memory mock of the demo building, matching scripts/seed.ts ("Residencias Los Samanes").
 * Mutated by the mock actions in data.ts so the demo feels live (state resets on page reload).
 */
import { periodMonth, usdc, computeFee } from "./format";
import { mockKey } from "./mockKeys";
import type { BudgetCategory, BudgetProposal, Community, Expense, Proposal, Unit } from "./types";

export const MOCK_ADMIN = mockKey(1);

export const VENDORS = {
  vigilancia: mockKey(101),
  limpieza: mockKey(102),
  ascensor: mockKey(103),
  electricidad: mockKey(104),
  ferreteria: mockKey(105),
  bombas: mockKey(106),
};

/** Seed deposits this into the reserve vault ("saldo inicial del fondo de reserva"). */
export const INITIAL_RESERVE = usdc(1200);

export interface MockState {
  community: Community;
  units: Unit[];
  categories: BudgetCategory[];
  expenses: Expense[];
  proposals: Proposal[];
  budgetProposals: BudgetProposal[];
  /** proposalAddress (payment or budget proposal) -> unitAddress -> approve */
  votes: Record<string, Record<string, boolean>>;
}

function ts(period: number, day: number, hour = 14): number {
  const { year, month } = periodMonth(period);
  return Math.floor(Date.UTC(year, month - 1, day, hour) / 1000);
}

export function buildMockState(): MockState {
  const CURRENT = 1; // period 1 = noviembre 2026 (see PERIOD_ONE_* in config.ts)
  const communityAddr = mockKey(2);

  const categories: BudgetCategory[] = [
    { address: mockKey(31), name: "Vigilancia", monthlyCap: usdc(400), spentThisPeriod: 0, period: CURRENT },
    { address: mockKey(32), name: "Limpieza", monthlyCap: usdc(200), spentThisPeriod: 0, period: CURRENT },
    { address: mockKey(33), name: "Ascensor (mantenimiento)", monthlyCap: usdc(150), spentThisPeriod: 0, period: CURRENT },
    { address: mockKey(34), name: "Electricidad áreas comunes", monthlyCap: usdc(120), spentThisPeriod: 0, period: CURRENT },
  ];
  const [vig, lim, , ele] = categories;

  const labels = ["Apto 1A", "Apto 1B", "Apto 2A", "Apto 2B", "Apto 3A", "Apto 3B"];
  const aliquots = [1800, 1800, 1700, 1700, 1500, 1500];
  const paidNow = [true, true, true, false, true, false];
  const units: Unit[] = labels.map((label, i) => ({
    address: mockKey(21 + i),
    community: communityAddr,
    owner: mockKey(11 + i),
    label,
    aliquotBps: aliquots[i],
    lastPaidPeriod: paidNow[i] ? CURRENT : 0,
  }));

  const expenses: Expense[] = [];
  const add = (e: Omit<Expense, "address" | "index">) =>
    expenses.push({ ...e, index: expenses.length, address: mockKey(1000 + expenses.length) });

  add({ kind: "Budget", category: vig.address, vendor: VENDORS.vigilancia, amount: usdc(350), description: "Servicio de vigilancia – noviembre", receiptUri: "/receipts/factura-vigilancia.svg", period: CURRENT, timestamp: ts(CURRENT, 3) });
  add({ kind: "Budget", category: lim.address, vendor: VENDORS.limpieza, amount: usdc(140), description: "Limpieza de áreas comunes", receiptUri: "/receipts/factura-limpieza.svg", period: CURRENT, timestamp: ts(CURRENT, 6) });
  add({ kind: "Budget", category: ele.address, vendor: VENDORS.electricidad, amount: usdc(85), description: "Factura de electricidad áreas comunes", receiptUri: "/receipts/factura-electricidad.svg", period: CURRENT, timestamp: ts(CURRENT, 12) });
  add({ kind: "PettyCash", category: null, vendor: VENDORS.ferreteria, amount: usdc(18.5), description: "Bombillos para el pasillo", receiptUri: "/receipts/recibo-caja-chica.svg", period: CURRENT, timestamp: ts(CURRENT, 18) });

  for (const c of categories) {
    c.spentThisPeriod = expenses.filter((e) => e.category === c.address && e.period === CURRENT).reduce((s, e) => s + e.amount, 0);
  }

  const openProposal: Proposal = {
    address: mockKey(42), index: 0, description: "Reparar bomba de agua", amount: usdc(300), vendor: VENDORS.bombas,
    quoteUri: "/receipts/cotizacion-bomba.svg", source: "Reserve", yesVotes: 2, noVotes: 0,
    deadline: Math.floor(Date.now() / 1000) + 7 * 24 * 3600, executed: false,
  };

  // Budget change voted by residents (shares proposal_count with payment proposals).
  const budgetProposal: BudgetProposal = {
    address: mockKey(43), index: 1, categoryName: "Vigilancia", isPettyCash: false,
    newCap: usdc(450), oldCap: usdc(400), yesVotes: 1, noVotes: 0,
    deadline: Math.floor(Date.now() / 1000) + 5 * 24 * 3600, executed: false,
  };

  const community: Community = {
    address: communityAddr,
    admin: MOCK_ADMIN,
    name: "Residencias Los Samanes",
    mint: mockKey(3),
    operatingVault: mockKey(4),
    reserveVault: mockKey(5),
    quorumBps: 5000,
    reserveBps: 1000,
    pettyCashCap: usdc(50),
    pettyCashSpent: usdc(18.5),
    currentPeriod: CURRENT,
    unitCount: units.length,
    categoryCount: categories.length,
    proposalCount: 2,
    expenseCount: expenses.length,
    monthlyBudget: categories.reduce((s, c) => s + c.monthlyCap, 0),
    totalAliquotBps: aliquots.reduce((s, a) => s + a, 0),
    operatingBalance: 0,
    reserveBalance: 0,
  };

  // Vault balances = fees paid - expenses (+ initial reserve deposit).
  let operating = 0;
  let reserve = INITIAL_RESERVE;
  for (const u of units) {
    const fee = computeFee(community, u);
    operating += fee.base * u.lastPaidPeriod;
    reserve += fee.reserve * u.lastPaidPeriod;
  }
  for (const e of expenses) operating -= e.amount;
  community.operatingBalance = operating;
  community.reserveBalance = reserve;

  return {
    community,
    units,
    categories,
    expenses,
    proposals: [openProposal],
    budgetProposals: [budgetProposal],
    votes: {
      [openProposal.address]: { [units[0].address]: true, [units[1].address]: true },
      [budgetProposal.address]: { [units[0].address]: true },
    },
  };
}
