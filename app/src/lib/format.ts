import { CLUSTER, PERIOD_ONE_MONTH, PERIOD_ONE_YEAR, USDC_DECIMALS } from "./config";
import type { Community, FeeBreakdown, Unit } from "./types";
import { VENDOR_LABELS } from "./vendors";

const BASE = 10 ** USDC_DECIMALS;

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 1234560000 -> "$1,234.56" */
export function formatUsdc(baseUnits: number): string {
  return usd.format(baseUnits / BASE);
}

/** "1,234.56" | "1234.5" -> base units. Returns NaN on invalid input. */
export function parseUsdc(input: string): number {
  const clean = input.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{0,6})?$/.test(clean)) return NaN;
  const [int, frac = ""] = clean.split(".");
  return Number(int) * BASE + Number(frac.padEnd(USDC_DECIMALS, "0"));
}

export function usdc(dollars: number): number {
  return Math.round(dollars * BASE);
}

export function bpsToPercent(bps: number): string {
  const v = bps / 100;
  return `${Number.isInteger(v) ? v : v.toFixed(2)}%`;
}

export function shortAddress(addr: string, chars = 4): string {
  if (!addr) return "";
  return `${addr.slice(0, chars)}…${addr.slice(-chars)}`;
}

export function vendorName(addr: string): string {
  return VENDOR_LABELS[addr] ?? shortAddress(addr);
}

export function explorerAddress(addr: string): string {
  return `https://explorer.solana.com/address/${addr}?cluster=${CLUSTER}`;
}

export function explorerTx(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=${CLUSTER}`;
}

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

/** Year/month (1-12) of a period index. */
export function periodMonth(period: number): { year: number; month: number } {
  const idx = PERIOD_ONE_MONTH - 1 + (period - 1);
  return { year: PERIOD_ONE_YEAR + Math.floor(idx / 12), month: (idx % 12) + 1 };
}

/** 5 -> "Noviembre 2026" */
export function periodLabel(period: number): string {
  const { year, month } = periodMonth(period);
  return `${MONTHS[month - 1]} ${year}`;
}

export function formatDate(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleDateString("es-VE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Mirrors pay_fee on-chain:
 * base = (monthlyBudget + pettyCashCap) * aliquotBps / 10000; reserve = base * reserveBps / 10000.
 * Integer (floor) division like Rust u64 math.
 */
export function computeFee(community: Pick<Community, "monthlyBudget" | "pettyCashCap" | "reserveBps">, unit: Pick<Unit, "aliquotBps">): FeeBreakdown {
  const total = community.monthlyBudget + community.pettyCashCap;
  const base = Math.floor((total * unit.aliquotBps) / 10000);
  const reserve = Math.floor((base * community.reserveBps) / 10000);
  return { base, reserve, total: base + reserve };
}

/** Unit is paid for period P. Exact for the current period; approximation for past periods. */
export function isPaidFor(unit: Unit, period: number): boolean {
  return unit.lastPaidPeriod >= period;
}

/** Votes needed for the "absolute majority" execution path: yes > unitCount / 2. */
export function majorityNeeded(unitCount: number): number {
  return Math.floor(unitCount / 2) + 1;
}
