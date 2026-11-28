"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useActionContext, useNow, useSnapshot } from "@/lib/hooks";
import { closeVoteRecord, getUnitByOwner, getUnitPaymentHistory, getUnitVotes, getUnits, onDataChange, payFee, vote, voteBudget, VOTE_DEPOSIT_SOL } from "@/lib/data";
import { bpsToPercent, computeFee, formatUsdc, periodLabel } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { CURRENCY_LABEL, USE_MOCK } from "@/lib/config";
import type { FeePayment, Unit } from "@/lib/types";
import ProposalCard, { BudgetProposalCard, budgetProposalTitle } from "./ProposalCard";
import WalletButton from "./WalletButton";
import { useToast } from "./Toast";
import { Badge, Button, Card, EmptyState, SectionTitle, Skeleton, Spinner } from "./ui";

export default function VecinoView() {
  const { publicKey } = useWallet();
  const ctx = useActionContext();
  const toast = useToast();
  const now = useNow();
  const { data } = useSnapshot();

  const owner = publicKey?.toBase58() ?? null;
  const [lookup, setLookup] = useState<{ owner: string; unit: Unit | null } | null>(null);
  const [demoUnits, setDemoUnits] = useState<Unit[]>([]);
  const [demoUnitAddr, setDemoUnitAddr] = useState<string>("");
  const [votes, setVotes] = useState<Record<string, boolean>>({});
  const [history, setHistory] = useState<FeePayment[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  // Wallet -> unit lookup. undefined = still loading.
  useEffect(() => {
    if (owner) getUnitByOwner(owner).then((unit) => setLookup({ owner, unit }));
  }, [owner]);
  const walletUnit: Unit | null | undefined = !owner ? null : lookup?.owner === owner ? lookup.unit : undefined;

  // Demo picker (mock mode only).
  useEffect(() => {
    if (USE_MOCK) getUnits().then((u) => {
      setDemoUnits(u);
      setDemoUnitAddr((prev) => prev || u.find((x) => x.label === "Apto 2B")?.address || u[0]?.address || "");
    });
  }, []);

  const demoUnit = demoUnits.find((u) => u.address === demoUnitAddr) ?? null;
  const usingDemo = USE_MOCK && !walletUnit;
  const unitAddr = walletUnit?.address ?? (usingDemo ? demoUnit?.address : undefined);
  // Fresh copy of the unit from the snapshot so it updates after paying.
  const unit = data?.units.find((u) => u.address === unitAddr) ?? null;
  const mockSigner = usingDemo ? demoUnit?.owner : undefined;

  useEffect(() => {
    if (!unitAddr) return;
    const load = () => {
      getUnitVotes(unitAddr).then(setVotes);
      getUnitPaymentHistory(unitAddr).then(setHistory);
    };
    load();
    return onDataChange(load);
  }, [unitAddr]);

  async function run(key: string, fn: () => Promise<{ signature: string }>, okMsg: string) {
    setBusy(key);
    try {
      const { signature } = await fn();
      toast("success", okMsg, signature);
    } catch (e) {
      toast("error", friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  if (!data || walletUnit === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40" />
        <Skeleton className="h-56" />
      </div>
    );
  }

  const c = data.community;

  if (!unit) {
    return (
      <Card className="p-6 mt-2">
        {publicKey ? (
          <EmptyState icon="🏠" title="Esta wallet no está registrada en el condominio">
            Pídele a la administración que registre tu apartamento con esta dirección.
          </EmptyState>
        ) : (
          <EmptyState icon="👛" title="Conecta tu wallet para ver tu apartamento">
            <div className="mt-3 flex justify-center">
              <WalletButton />
            </div>
          </EmptyState>
        )}
      </Card>
    );
  }

  const fee = computeFee(c, unit);
  const paid = unit.lastPaidPeriod === c.currentPeriod;
  const open = data.proposals.filter((p) => !p.executed);
  const openBudget = data.budgetProposals.filter((p) => !p.executed);
  // Votes on finished proposals still hold a rent deposit that can be refunded.
  const refundable = [
    ...data.proposals.map((p) => ({ address: p.address, title: p.description, executed: p.executed, deadline: p.deadline })),
    ...data.budgetProposals.map((p) => ({ address: p.address, title: `Presupuesto: ${budgetProposalTitle(p)}`, executed: p.executed, deadline: p.deadline })),
  ].filter((p) => votes[p.address] !== undefined && (p.executed || now > p.deadline));

  /** My previous vote, "closed" badge, or Aprobar / Rechazar buttons. */
  function voteControls(address: string, deadline: number, cast: (approve: boolean) => Promise<{ signature: string }>) {
    const myVote = votes[address];
    if (myVote !== undefined) {
      return <Badge tone={myVote ? "emerald" : "red"}>{myVote ? "Votaste a favor" : "Votaste en contra"}</Badge>;
    }
    if (now > deadline) return <Badge>Votación cerrada</Badge>;
    return (
      <>
        <Button
          className="flex-1 sm:flex-none"
          disabled={!!busy}
          onClick={() => run(`yes-${address}`, () => cast(true), "Voto registrado: a favor")}
        >
          {busy === `yes-${address}` && <Spinner />} Aprobar
        </Button>
        <Button
          variant="danger"
          className="flex-1 sm:flex-none"
          disabled={!!busy}
          onClick={() => run(`no-${address}`, () => cast(false), "Voto registrado: en contra")}
        >
          {busy === `no-${address}` && <Spinner />} Rechazar
        </Button>
      </>
    );
  }

  return (
    <div className="space-y-5">
      {usingDemo && (
        <div className="rounded-2xl border border-dashed border-teal-300 bg-teal-50/60 p-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-teal-900">Modo demo · ver como:</span>
          <select
            value={demoUnitAddr}
            onChange={(e) => setDemoUnitAddr(e.target.value)}
            className="rounded-lg border border-teal-200 bg-white px-2 py-1 text-sm"
          >
            {demoUnits.map((u) => (
              <option key={u.address} value={u.address}>{u.label}</option>
            ))}
          </select>
          <span className="text-teal-800/80 text-xs">Las transacciones son simuladas.</span>
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-5">
        <Card className="p-5 md:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Mi apartamento</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">{unit.label}</p>
          <p className="text-sm text-slate-500">{c.name}</p>
          <div className="mt-4 rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Mi alícuota</p>
            <p className="text-xl font-bold text-slate-900">{bpsToPercent(unit.aliquotBps)}</p>
            <p className="text-xs text-slate-500">del presupuesto mensual de {formatUsdc(c.monthlyBudget + c.pettyCashCap)}</p>
          </div>
        </Card>

        <Card className="p-5 md:col-span-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Mi cuota · {periodLabel(c.currentPeriod)}</p>
              <p className="mt-1 text-3xl font-extrabold tabular-nums text-slate-900">{formatUsdc(fee.total)}</p>
              <p className="text-xs text-slate-500">{CURRENCY_LABEL}</p>
            </div>
            {paid ? <Badge tone="emerald">✅ Pagado</Badge> : <Badge tone="amber">⏳ Pendiente</Badge>}
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">Cuota base → cuenta operativa</dt>
              <dd className="font-medium tabular-nums">{formatUsdc(fee.base)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Fondo de reserva ({bpsToPercent(c.reserveBps)}) → bóveda de reserva</dt>
              <dd className="font-medium tabular-nums">{formatUsdc(fee.reserve)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-2">
              <dt className="font-semibold">Total</dt>
              <dd className="font-bold tabular-nums">{formatUsdc(fee.total)}</dd>
            </div>
          </dl>
          <Button
            className="mt-4 w-full"
            disabled={paid || busy === "pay"}
            onClick={() => run("pay", () => payFee(ctx, unit.address, mockSigner), `Cuota de ${periodLabel(c.currentPeriod)} pagada. ¡Gracias!`)}
          >
            {busy === "pay" && <Spinner />}
            {paid ? "Cuota de este mes pagada" : `Pagar cuota · ${formatUsdc(fee.total)}`}
          </Button>
          <p className="mt-2 text-xs text-slate-500 text-center">El dinero va a la bóveda del condominio, no a la administración.</p>
        </Card>
      </div>

      <Card className="p-4 sm:p-5">
        <SectionTitle title="Propuestas abiertas" subtitle="Gastos extraordinarios y cambios de presupuesto · un voto por apartamento" />
        {open.length === 0 && openBudget.length === 0 ? (
          <EmptyState icon="🗳️" title="No hay propuestas abiertas" />
        ) : (
          <div className="space-y-3">
            {open.map((p) => (
              <ProposalCard key={p.address} proposal={p} unitCount={c.unitCount} now={now}>
                {voteControls(p.address, p.deadline, (approve) => vote(ctx, p.address, unit.address, approve, mockSigner))}
              </ProposalCard>
            ))}
            {openBudget.map((p) => (
              <BudgetProposalCard key={p.address} proposal={p} unitCount={c.unitCount} quorumBps={c.quorumBps} now={now}>
                {voteControls(p.address, p.deadline, (approve) => voteBudget(ctx, p.address, unit.address, approve, mockSigner))}
              </BudgetProposalCard>
            ))}
          </div>
        )}
      </Card>

      {refundable.length > 0 && (
        <Card className="p-4 sm:p-5">
          <SectionTitle
            title="Recupera el depósito de tus votos"
            subtitle={`Cada voto guarda un depósito de ${VOTE_DEPOSIT_SOL} SOL en Solana. Al terminar la votación, te lo devolvemos.`}
          />
          <ul className="divide-y divide-slate-100">
            {refundable.map((p) => (
              <li key={p.address} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="font-medium text-slate-800">
                  {p.title}
                  <span className="ml-2 text-xs font-normal text-slate-500">{p.executed ? "ejecutada" : "votación cerrada"}</span>
                </span>
                <Button
                  variant="secondary"
                  disabled={!!busy}
                  onClick={() =>
                    run(`refund-${p.address}`, () => closeVoteRecord(ctx, p.address, unit.address, mockSigner), "Depósito devuelto a tu wallet")
                  }
                >
                  {busy === `refund-${p.address}` && <Spinner />} Recuperar {VOTE_DEPOSIT_SOL} SOL
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-4 sm:p-5">
        <SectionTitle title="Mis pagos" />
        {history.length === 0 ? (
          <EmptyState icon="🧾" title="Todavía no hay pagos registrados" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {history.map((h) => (
              <li key={h.period} className="flex items-center justify-between py-2.5 text-sm">
                <span className="font-medium text-slate-800">{periodLabel(h.period)}</span>
                <span className="flex items-center gap-3">
                  <span className="tabular-nums text-slate-600">{formatUsdc(h.base + h.reserve)}</span>
                  <Badge tone="emerald">Pagado</Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
