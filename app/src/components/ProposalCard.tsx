"use client";

import type { ReactNode } from "react";
import { formatDate, formatUsdc, majorityNeeded, vendorName, explorerAddress } from "@/lib/format";
import { isProposalApproved } from "@/lib/data";
import type { BudgetProposal, Proposal } from "@/lib/types";
import { Badge } from "./ui";

export default function ProposalCard({
  proposal, unitCount, now, children,
}: { proposal: Proposal; unitCount: number; now: number; children?: ReactNode }) {
  const need = majorityNeeded(unitCount);
  const closed = proposal.executed || (now > 0 && now > proposal.deadline);
  const approved = proposal.yesVotes >= need;

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">{proposal.description}</p>
          <p className="text-sm text-slate-500">
            Proveedor: {vendorName(proposal.vendor)} · Fondo {proposal.source === "Reserve" ? "de reserva" : "operativo"}
          </p>
        </div>
        <div className="text-right shrink-0 space-y-1">
          <p className="font-bold text-slate-900 tabular-nums text-lg">{formatUsdc(proposal.amount)}</p>
          {proposal.executed ? (
            <Badge tone="emerald">✅ Ejecutada y pagada</Badge>
          ) : closed ? (
            <Badge tone="slate">Votación cerrada</Badge>
          ) : approved ? (
            <Badge tone="teal">Aprobada · lista para pagar</Badge>
          ) : (
            <Badge tone="amber">🗳️ En votación</Badge>
          )}
        </div>
      </div>

      <VoteBar p={proposal} unitCount={unitCount} />

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <a href={proposal.quoteUri} target="_blank" rel="noreferrer" className="text-teal-700 font-medium hover:underline">
          Ver cotización
        </a>
        <a href={explorerAddress(proposal.address)} target="_blank" rel="noreferrer" className="text-slate-500 hover:underline">
          Ver en Solana Explorer ↗
        </a>
        {children && <div className="flex gap-2 w-full sm:w-auto sm:ml-auto">{children}</div>}
      </div>
    </div>
  );
}

type Votable = Pick<Proposal, "yesVotes" | "noVotes" | "deadline" | "executed">;

/** Yes/no bar with the absolute-majority marker (shared by payment and budget proposals). */
function VoteBar({ p, unitCount }: { p: Votable; unitCount: number }) {
  const need = majorityNeeded(unitCount);
  const approved = p.yesVotes >= need;
  const yesPct = unitCount ? Math.min(100, (p.yesVotes / unitCount) * 100) : 0;
  const noPct = unitCount ? Math.min(100 - yesPct, (p.noVotes / unitCount) * 100) : 0;
  const majorityPct = unitCount ? (need / unitCount) * 100 : 50;
  return (
    <div className="mt-3">
      <div className="relative h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
        <div className="h-full bg-emerald-500" style={{ width: `${yesPct}%` }} />
        <div className="h-full bg-red-400" style={{ width: `${noPct}%` }} />
        <div className="absolute top-0 bottom-0 w-0.5 bg-slate-700/60" style={{ left: `${majorityPct}%` }} title="Mayoría absoluta" />
      </div>
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-slate-600">
        <span>
          <b className="text-emerald-700">{p.yesVotes} a favor</b> · <b className="text-red-600">{p.noVotes} en contra</b> · de {unitCount} apartamentos
        </span>
        <span>
          {p.executed
            ? `Cerró el ${formatDate(p.deadline)}`
            : approved
              ? "Mayoría alcanzada"
              : `Faltan ${need - p.yesVotes} votos a favor · cierra ${formatDate(p.deadline)}`}
        </span>
      </div>
    </div>
  );
}

/** Title of a budget change, e.g. "Vigilancia" / "Caja chica". */
export function budgetProposalTitle(p: BudgetProposal): string {
  return p.isPettyCash ? "Caja chica" : p.categoryName;
}

export function BudgetProposalCard({
  proposal, unitCount, quorumBps, now, children,
}: { proposal: BudgetProposal; unitCount: number; quorumBps: number; now: number; children?: ReactNode }) {
  const approved = now > 0 && isProposalApproved(proposal, unitCount, quorumBps, now);
  const closed = now > 0 && now > proposal.deadline;
  const isNew = !proposal.isPettyCash && proposal.oldCap === 0;
  const diff = proposal.newCap - proposal.oldCap;

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="teal">Presupuesto</Badge>
            {isNew && <Badge tone="violet">Nueva categoría</Badge>}
          </div>
          <p className="mt-1 font-semibold text-slate-900">{budgetProposalTitle(proposal)}</p>
          <p className="text-sm text-slate-600 tabular-nums">
            {isNew ? (
              <>Tope de <b className="text-slate-900">{formatUsdc(proposal.newCap)}</b> al mes</>
            ) : (
              <>
                <span className="text-slate-500 line-through decoration-slate-300">{formatUsdc(proposal.oldCap)}</span>
                {" → "}
                <b className="text-slate-900">{formatUsdc(proposal.newCap)}</b> al mes
              </>
            )}
          </p>
        </div>
        <div className="text-right shrink-0 space-y-1">
          {!isNew && diff !== 0 && (
            <p className={`font-bold tabular-nums text-lg ${diff > 0 ? "text-amber-700" : "text-emerald-700"}`}>
              {diff > 0 ? "+" : "−"}{formatUsdc(Math.abs(diff))}
            </p>
          )}
          {proposal.executed ? (
            <Badge tone="emerald">✅ Aplicada</Badge>
          ) : approved ? (
            <Badge tone="teal">Aprobada · lista para aplicar</Badge>
          ) : closed ? (
            <Badge tone="slate">Rechazada o vencida</Badge>
          ) : (
            <Badge tone="amber">🗳️ En votación</Badge>
          )}
        </div>
      </div>

      <VoteBar p={proposal} unitCount={unitCount} />

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <a href={explorerAddress(proposal.address)} target="_blank" rel="noreferrer" className="text-slate-500 hover:underline">
          Ver en Solana Explorer ↗
        </a>
        {children && <div className="flex gap-2 w-full sm:w-auto sm:ml-auto">{children}</div>}
      </div>
    </div>
  );
}
