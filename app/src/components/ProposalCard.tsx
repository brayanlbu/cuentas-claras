"use client";

import type { ReactNode } from "react";
import { formatDate, formatUsdc, majorityNeeded, vendorName, explorerAddress } from "@/lib/format";
import type { Proposal } from "@/lib/types";
import { Badge } from "./ui";

export default function ProposalCard({
  proposal, unitCount, now, children,
}: { proposal: Proposal; unitCount: number; now: number; children?: ReactNode }) {
  const need = majorityNeeded(unitCount);
  const closed = proposal.executed || (now > 0 && now > proposal.deadline);
  const approved = proposal.yesVotes >= need;
  const yesPct = Math.min(100, (proposal.yesVotes / unitCount) * 100);
  const noPct = Math.min(100 - yesPct, (proposal.noVotes / unitCount) * 100);
  const majorityPct = (need / unitCount) * 100;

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

      <div className="mt-3">
        <div className="relative h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
          <div className="h-full bg-emerald-500" style={{ width: `${yesPct}%` }} />
          <div className="h-full bg-red-400" style={{ width: `${noPct}%` }} />
          <div className="absolute top-0 bottom-0 w-0.5 bg-slate-700/60" style={{ left: `${majorityPct}%` }} title="Mayoría absoluta" />
        </div>
        <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-slate-600">
          <span>
            <b className="text-emerald-700">{proposal.yesVotes} a favor</b> · <b className="text-red-600">{proposal.noVotes} en contra</b> · de {unitCount} apartamentos
          </span>
          <span>
            {proposal.executed
              ? `Cerró el ${formatDate(proposal.deadline)}`
              : approved
                ? "Mayoría alcanzada"
                : `Faltan ${need - proposal.yesVotes} votos a favor · cierra ${formatDate(proposal.deadline)}`}
          </span>
        </div>
      </div>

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
