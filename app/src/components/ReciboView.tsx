"use client";

import { useState } from "react";
import { useSnapshot, useNow } from "@/lib/hooks";
import {
  bpsToPercent, computeFee, explorerAddress, formatDate, formatUsdc, isPaidFor, periodLabel, shortAddress, vendorName,
} from "@/lib/format";
import { CURRENCY_LABEL, USE_MOCK } from "@/lib/config";
import type { CommunitySnapshot, Expense } from "@/lib/types";
import ProposalCard, { BudgetProposalCard } from "./ProposalCard";
import { Badge, Card, EmptyState, ProgressBar, SectionTitle, Skeleton } from "./ui";

export default function ReciboView() {
  const [period, setPeriod] = useState<number | undefined>(undefined);
  const { data, error } = useSnapshot(period);
  const now = useNow();

  if (error) {
    return (
      <Card className="mt-4">
        <EmptyState icon="📡" title="No pudimos leer los datos de Solana">
          Revisa tu conexión e intenta de nuevo. ({error})
        </EmptyState>
      </Card>
    );
  }
  if (!data) return <ReciboSkeleton />;

  return (
    <div className="space-y-5">
      <Hero data={data} onPeriod={setPeriod} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Ingresos data={data} />
        <GastosPorCategoria data={data} />
      </div>
      <DetalleGastos data={data} />
      <Propuestas data={data} now={now} />
    </div>
  );
}

function Hero({ data, onPeriod }: { data: CommunitySnapshot; onPeriod: (p: number) => void }) {
  const { community: c, period } = data;
  const isCurrent = period === c.currentPeriod;
  const fees = data.units.map((u) => ({ u, fee: computeFee(c, u) }));
  const expected = fees.reduce((s, f) => s + f.fee.total, 0);
  const collected = fees.filter((f) => isPaidFor(f.u, period)).reduce((s, f) => s + f.fee.total, 0);
  const paidCount = fees.filter((f) => isPaidFor(f.u, period)).length;
  const spent = data.expenses.reduce((s, e) => s + e.amount, 0);
  const budget = c.monthlyBudget + c.pettyCashCap;

  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-800 via-teal-700 to-emerald-600 text-white shadow-lg">
      <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" aria-hidden />
      <div className="absolute -left-10 bottom-0 h-32 w-32 rounded-full bg-white/5" aria-hidden />
      <div className="relative p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-teal-100">Recibo de condominio</p>
          <a
            href={explorerAddress(c.address)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium hover:bg-white/25"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Verificable en Solana {USE_MOCK ? "(demo)" : "devnet"}
          </a>
        </div>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight">{c.name}</h1>

        <div className="mt-4 flex items-center gap-2">
          <button
            onClick={() => onPeriod(period - 1)}
            disabled={period <= 1}
            className="grid h-9 w-9 place-items-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40"
            aria-label="Mes anterior"
          >
            ‹
          </button>
          <select
            value={period}
            onChange={(e) => onPeriod(Number(e.target.value))}
            className="h-9 rounded-full bg-white text-teal-900 font-semibold text-sm px-3 pr-8 focus:outline-none focus:ring-2 focus:ring-white/60"
            aria-label="Mes"
          >
            {Array.from({ length: c.currentPeriod }, (_, i) => c.currentPeriod - i).map((p) => (
              <option key={p} value={p}>
                {periodLabel(p)}
                {p === c.currentPeriod ? " (actual)" : ""}
              </option>
            ))}
          </select>
          <button
            onClick={() => onPeriod(period + 1)}
            disabled={isCurrent}
            className="grid h-9 w-9 place-items-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40"
            aria-label="Mes siguiente"
          >
            ›
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <BalanceCard label="Fondo de reserva" value={c.reserveBalance} note={`${bpsToPercent(c.reserveBps)} de cada cuota`} />
          <BalanceCard label="Cuenta operativa" value={c.operatingBalance} note="Para gastos del mes" />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <Stat label="Cobrado" value={`${formatUsdc(collected)}`} sub={`de ${formatUsdc(expected)} · ${paidCount}/${data.units.length} aptos`} />
          <Stat label="Gastado" value={formatUsdc(spent)} sub={`presupuesto ${formatUsdc(budget)}`} />
        </div>
        <p className="mt-4 text-[11px] text-teal-100/90">
          Montos en {CURRENCY_LABEL}. Saldos actuales de las bóvedas del programa — la administración no puede mover estos fondos.
        </p>
      </div>
    </section>
  );
}

function BalanceCard({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="rounded-2xl bg-white text-slate-900 p-3.5 sm:p-4 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 text-xl sm:text-2xl font-extrabold tabular-nums tracking-tight">{formatUsdc(value)}</p>
      <p className="text-[11px] text-slate-500 mt-0.5">{note}</p>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl bg-white/10 ring-1 ring-inset ring-white/15 px-3.5 py-2.5">
      <p className="text-[11px] uppercase tracking-wider text-teal-100">{label}</p>
      <p className="font-bold text-base tabular-nums">{value}</p>
      <p className="text-[11px] text-teal-100/90 leading-tight">{sub}</p>
    </div>
  );
}

function Ingresos({ data }: { data: CommunitySnapshot }) {
  const { community: c, period } = data;
  const pending = data.units.filter((u) => !isPaidFor(u, period)).length;
  return (
    <Card className="p-4 sm:p-5">
      <SectionTitle
        title="Ingresos"
        subtitle={`Cuotas de ${periodLabel(period)}`}
        right={pending > 0 ? <Badge tone="amber">{pending} pendiente{pending > 1 ? "s" : ""}</Badge> : <Badge tone="emerald">Todos al día</Badge>}
      />
      <ul className="divide-y divide-slate-100">
        {data.units.map((u) => {
          const fee = computeFee(c, u);
          const paid = isPaidFor(u, period);
          return (
            <li key={u.address} className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${paid ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                  {u.label.replace("Apto ", "")}
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{u.label}</p>
                  <p className="text-xs text-slate-500">Alícuota {bpsToPercent(u.aliquotBps)}</p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className={`font-semibold tabular-nums ${paid ? "text-slate-900" : "text-amber-700"}`}>{formatUsdc(fee.total)}</p>
                <p className={`text-xs font-medium ${paid ? "text-emerald-700" : "text-amber-700"}`}>{paid ? "✅ Pagado" : "⏳ Pendiente"}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function GastosPorCategoria({ data }: { data: CommunitySnapshot }) {
  const { community: c } = data;
  const rows = [
    ...data.categories.map((cat) => ({ key: cat.address, name: cat.name, spent: cat.spentInPeriod, cap: cat.monthlyCap })),
    { key: "petty", name: "Caja chica", spent: data.pettyCashSpentInPeriod, cap: c.pettyCashCap },
  ];
  return (
    <Card className="p-4 sm:p-5">
      <SectionTitle title="Gastos por categoría" subtitle="Límites mensuales impuestos por el programa" />
      <ul className="space-y-4">
        {rows.map((r) => {
          const ratio = r.cap ? r.spent / r.cap : 0;
          return (
            <li key={r.key}>
              <div className="flex items-baseline justify-between gap-3 mb-1.5">
                <p className="text-sm font-medium text-slate-800 truncate">{r.name}</p>
                <p className="text-sm tabular-nums shrink-0">
                  <span className="font-semibold text-slate-900">{formatUsdc(r.spent)}</span>
                  <span className="text-slate-400"> / {formatUsdc(r.cap)}</span>
                </p>
              </div>
              <ProgressBar value={r.spent} max={r.cap} />
              <p className={`mt-1 text-xs ${ratio >= 1 ? "text-amber-700 font-medium" : ratio >= 0.8 ? "text-amber-700" : "text-slate-500"}`}>
                {ratio >= 1 ? "Límite alcanzado: el programa bloquea más gastos" : `Disponible ${formatUsdc(Math.max(0, r.cap - r.spent))} · ${Math.round(ratio * 100)}% usado`}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 flex items-center gap-1.5 rounded-lg bg-teal-50 px-3 py-2 text-xs text-teal-900">
        <span aria-hidden>🗳️</span> Los topes solo cambian con el voto de los vecinos.
      </p>
    </Card>
  );
}

const KIND: Record<Expense["kind"], { label: string; tone: "teal" | "amber" | "violet" }> = {
  Budget: { label: "Presupuesto", tone: "teal" },
  PettyCash: { label: "Caja chica", tone: "amber" },
  Extraordinary: { label: "Extraordinario", tone: "violet" },
};

function DetalleGastos({ data }: { data: CommunitySnapshot }) {
  const catName = (addr: string | null) => data.categories.find((c) => c.address === addr)?.name;
  return (
    <Card className="p-4 sm:p-5">
      <SectionTitle title="Detalle de gastos" subtitle="Cada pago sale de la bóveda directo al proveedor" />
      {data.expenses.length === 0 ? (
        <EmptyState icon="🧾" title="Sin gastos registrados este mes">Cuando la administración pague un proveedor, aparecerá aquí con su factura.</EmptyState>
      ) : (
        <ul className="divide-y divide-slate-100">
          {data.expenses.map((e) => (
            <li key={e.address} className="py-3.5 first:pt-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={KIND[e.kind].tone}>{KIND[e.kind].label}</Badge>
                    {catName(e.category) && <span className="text-xs text-slate-500">{catName(e.category)}</span>}
                  </div>
                  <p className="mt-1 font-medium text-slate-900">{e.description}</p>
                  <p className="text-xs text-slate-500">
                    Pagado a <span className="font-medium text-slate-700" title={e.vendor}>{vendorName(e.vendor)}</span>
                    {vendorName(e.vendor) !== shortAddress(e.vendor) && <span className="font-mono hidden sm:inline"> · {shortAddress(e.vendor)}</span>}
                    {" · "}
                    {formatDate(e.timestamp)}
                  </p>
                </div>
                <p className="font-bold tabular-nums text-slate-900 shrink-0">{formatUsdc(e.amount)}</p>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <a href={e.receiptUri} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-teal-700 font-medium hover:underline">
                  🧾 Ver factura
                </a>
                <a href={explorerAddress(e.address)} target="_blank" rel="noreferrer" className="text-slate-500 hover:text-slate-700 hover:underline">
                  Ver en Solana Explorer ↗
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Propuestas({ data, now }: { data: CommunitySnapshot; now: number }) {
  const c = data.community;
  const open = data.proposals.filter((p) => !p.executed);
  const executed = data.proposals.filter((p) => p.executed);
  const budget = [...data.budgetProposals.filter((p) => !p.executed), ...data.budgetProposals.filter((p) => p.executed)];
  return (
    <Card className="p-4 sm:p-5">
      <SectionTitle title="Propuestas" subtitle="Gastos extraordinarios votados por los vecinos" />
      {data.proposals.length === 0 ? (
        <EmptyState icon="🗳️" title="No hay propuestas todavía" />
      ) : (
        <div className="space-y-3">
          {[...open, ...executed].map((p) => (
            <ProposalCard key={p.address} proposal={p} unitCount={c.unitCount} now={now} />
          ))}
        </div>
      )}
      {budget.length > 0 && (
        <div className="mt-6 border-t border-slate-100 pt-5">
          <SectionTitle title="Cambios de presupuesto" subtitle="Subir, bajar o crear un tope mensual requiere el voto de los vecinos" />
          <div className="space-y-3">
            {budget.map((p) => (
              <BudgetProposalCard key={p.address} proposal={p} unitCount={c.unitCount} quorumBps={c.quorumBps} now={now} />
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

function ReciboSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-80 rounded-3xl" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}
