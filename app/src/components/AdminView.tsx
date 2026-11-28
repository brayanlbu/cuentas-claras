"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { useActionContext, useNow, useSnapshot } from "@/lib/hooks";
import {
  addUnit, advancePeriod, createBudgetProposal, createProposal, DEMO_ADMIN, executeBudgetProposal, executeProposal, isProposalApproved,
  setBudgetCategory, spendFromBudget, spendPettyCash,
} from "@/lib/data";
import { bpsToPercent, formatUsdc, parseUsdc, periodLabel, shortAddress } from "@/lib/format";
import { friendlyError, type ErrorContext } from "@/lib/errors";
import { USE_MOCK } from "@/lib/config";
import { VENDOR_LABELS } from "@/lib/vendors";
import type { CommunitySnapshot, ProposalSource, TxResult } from "@/lib/types";
import ProposalCard, { BudgetProposalCard, budgetProposalTitle } from "./ProposalCard";
import WalletButton from "./WalletButton";
import { useToast } from "./Toast";
import { Badge, Button, Card, EmptyState, Field, inputClass, SectionTitle, Skeleton, Spinner } from "./ui";

const PETTY = "__petty__";
const NEW_CATEGORY = "__new__";

function isPubkey(s: string): boolean {
  try {
    new PublicKey(s.trim());
    return true;
  } catch {
    return false;
  }
}

/** Shared submit helper: runs the action, shows toast + inline friendly error. */
function useRunner() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  async function run(key: string, fn: () => Promise<TxResult>, okMsg: string, errCtx: ErrorContext = {}): Promise<boolean> {
    setBusy(key);
    setErrors((e) => ({ ...e, [key]: null }));
    try {
      const { signature } = await fn();
      toast("success", okMsg, signature);
      return true;
    } catch (err) {
      const msg = friendlyError(err, errCtx);
      setErrors((e) => ({ ...e, [key]: msg }));
      toast("error", msg);
      return false;
    } finally {
      setBusy(null);
    }
  }
  const fail = (key: string, msg: string) => setErrors((e) => ({ ...e, [key]: msg }));
  return { busy, errors, run, fail };
}

export default function AdminView() {
  const { publicKey } = useWallet();
  const { data } = useSnapshot();
  const [demo, setDemo] = useState(false);

  if (!data) return <Skeleton className="h-96" />;
  const isAdmin = publicKey?.toBase58() === data.community.admin;

  if (!isAdmin && !demo) {
    return (
      <Card className="p-6 mt-2">
        <EmptyState icon="🔐" title="Esta sección es solo para la administración">
          <p>
            Conecta la wallet de administración de <b>{data.community.name}</b> ({shortAddress(data.community.admin)}).
            {publicKey && " La wallet conectada no es la de administración."}
          </p>
          <p className="mt-1">Aun siendo admin, el programa limita cuánto se puede gastar y paga directo a los proveedores.</p>
          <div className="mt-4 flex flex-col items-center gap-2">
            <WalletButton />
            {USE_MOCK && (
              <Button variant="ghost" onClick={() => setDemo(true)}>
                Entrar en modo demo como administración
              </Button>
            )}
          </div>
        </EmptyState>
      </Card>
    );
  }

  const signer = isAdmin ? undefined : DEMO_ADMIN;
  return <AdminPanel data={data} mockSigner={signer} />;
}

function AdminPanel({ data, mockSigner }: { data: CommunitySnapshot; mockSigner?: string }) {
  const c = data.community;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Administración</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{c.name}</h1>
          <p className="text-sm text-slate-500">
            Mes actual: <b>{periodLabel(c.currentPeriod)}</b> · Operativa {formatUsdc(c.operatingBalance)} · Reserva {formatUsdc(c.reserveBalance)}
          </p>
        </div>
        {mockSigner && <Badge tone="teal">Modo demo</Badge>}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <ExpenseForm data={data} mockSigner={mockSigner} />
        <ProposalsAdmin data={data} mockSigner={mockSigner} />
        {c.unitCount === 0 ? <CategoryForm data={data} mockSigner={mockSigner} /> : <BudgetProposalForm data={data} mockSigner={mockSigner} />}
        <UnitForm data={data} mockSigner={mockSigner} />
        <AdvanceMonth data={data} mockSigner={mockSigner} />
      </div>
    </div>
  );
}

function FormCard({ title, subtitle, children, onSubmit }: { title: string; subtitle?: string; children: ReactNode; onSubmit?: (e: FormEvent) => void }) {
  return (
    <Card className="p-4 sm:p-5">
      <SectionTitle title={title} subtitle={subtitle} />
      {onSubmit ? (
        <form onSubmit={onSubmit} className="space-y-3" noValidate>
          {children}
        </form>
      ) : (
        <div className="space-y-3">{children}</div>
      )}
    </Card>
  );
}

function InlineError({ msg }: { msg?: string | null }) {
  if (!msg) return null;
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800 flex gap-2">
      <span aria-hidden>⛔</span>
      <span>{msg}</span>
    </div>
  );
}

function VendorInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Dirección del proveedor (wallet)" hint="El pago sale de la bóveda directo a esta wallet.">
      <input className={`${inputClass} font-mono`} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Ej. 7xKX…" />
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {Object.entries(VENDOR_LABELS).map(([addr, label]) => (
          <button type="button" key={addr} onClick={() => onChange(addr)} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-200">
            {label}
          </button>
        ))}
      </div>
    </Field>
  );
}

function ExpenseForm({ data, mockSigner }: { data: CommunitySnapshot; mockSigner?: string }) {
  const ctx = useActionContext();
  const { busy, errors, run, fail } = useRunner();
  const [target, setTarget] = useState<string>(data.categories[0]?.address ?? PETTY);
  const [vendor, setVendor] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [receipt, setReceipt] = useState("");

  const cat = data.categories.find((x) => x.address === target);
  const available = cat ? cat.monthlyCap - cat.spentInPeriod : data.community.pettyCashCap - data.pettyCashSpentInPeriod;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const amt = parseUsdc(amount);
    if (!isPubkey(vendor)) return fail("expense", "La dirección del proveedor no es una wallet de Solana válida.");
    if (!(amt > 0)) return fail("expense", "Escribe un monto válido, por ejemplo 150.00");
    if (!description.trim()) return fail("expense", "Agrega una descripción del gasto.");
    const input = { vendor: vendor.trim(), amount: amt, description: description.trim(), receiptUri: receipt.trim() };
    const ok = await run(
      "expense",
      () => (cat ? spendFromBudget(ctx, cat.address, input, mockSigner) : spendPettyCash(ctx, input, mockSigner)),
      `Gasto pagado a ${VENDOR_LABELS[input.vendor] ?? shortAddress(input.vendor)}: ${formatUsdc(amt)}`,
      { categoryName: cat?.name },
    );
    if (ok) {
      setAmount("");
      setDescription("");
    }
  }

  return (
    <FormCard title="Registrar gasto" subtitle="El programa rechaza gastos que superen el límite del mes" onSubmit={submit}>
      <Field label="Tipo de gasto">
        <select className={inputClass} value={target} onChange={(e) => setTarget(e.target.value)}>
          <optgroup label="Presupuesto">
            {data.categories.map((x) => (
              <option key={x.address} value={x.address}>{x.name}</option>
            ))}
          </optgroup>
          <option value={PETTY}>Caja chica</option>
        </select>
      </Field>
      <p className="text-xs text-slate-600 -mt-1">
        Disponible este mes: <b className={available <= 0 ? "text-amber-700" : "text-slate-900"}>{formatUsdc(Math.max(0, available))}</b>
      </p>
      <VendorInput value={vendor} onChange={setVendor} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Monto (USDC)">
          <input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="200.00" />
        </Field>
        <Field label="Descripción">
          <input className={inputClass} maxLength={64} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Vigilancia 2da quincena" />
        </Field>
      </div>
      <Field label="Enlace de la factura" hint="Obligatorio: queda público junto al gasto.">
        <input className={inputClass} maxLength={200} value={receipt} onChange={(e) => setReceipt(e.target.value)} placeholder="https://… o /receipts/factura.svg" />
      </Field>
      <InlineError msg={errors.expense} />
      <Button type="submit" className="w-full" disabled={busy === "expense"}>
        {busy === "expense" && <Spinner />} Pagar al proveedor
      </Button>
    </FormCard>
  );
}

function ProposalsAdmin({ data, mockSigner }: { data: CommunitySnapshot; mockSigner?: string }) {
  const ctx = useActionContext();
  const now = useNow();
  const { busy, errors, run, fail } = useRunner();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [vendor, setVendor] = useState("");
  const [quote, setQuote] = useState("");
  const [deadline, setDeadline] = useState("");
  const [source, setSource] = useState<ProposalSource>("Reserve");
  const c = data.community;
  const pending = data.proposals.filter((p) => !p.executed);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const amt = parseUsdc(amount);
    if (!description.trim()) return fail("proposal", "Describe la propuesta.");
    if (!(amt > 0)) return fail("proposal", "Escribe un monto válido.");
    if (!isPubkey(vendor)) return fail("proposal", "La dirección del proveedor no es válida.");
    if (!deadline) return fail("proposal", "Elige la fecha de cierre de la votación.");
    const ok = await run(
      "proposal",
      () =>
        createProposal(ctx, {
          description: description.trim(), amount: amt, vendor: vendor.trim(), quoteUri: quote.trim(),
          deadline: Math.floor(new Date(`${deadline}T23:59:00`).getTime() / 1000), source,
        }, mockSigner),
      "Propuesta creada. Los vecinos ya pueden votar.",
    );
    if (ok) {
      setDescription("");
      setAmount("");
    }
  }

  return (
    <FormCard title="Propuestas" subtitle="Reparaciones extraordinarias o uso del fondo de reserva">
      {pending.length > 0 && (
        <div className="space-y-3">
          {pending.map((p) => {
            const approved = isProposalApproved(p, c.unitCount, c.quorumBps, now);
            return (
              <ProposalCard key={p.address} proposal={p} unitCount={c.unitCount} now={now}>
                <Button
                  disabled={!approved || !!busy}
                  onClick={() => run(`exec-${p.address}`, () => executeProposal(ctx, p.address, mockSigner), "Propuesta ejecutada: proveedor pagado directo desde la bóveda")}
                >
                  {busy === `exec-${p.address}` && <Spinner />} {approved ? "Ejecutar y pagar" : "Aún no aprobada"}
                </Button>
              </ProposalCard>
            );
          })}
          {pending.map((p) => <InlineError key={p.address} msg={errors[`exec-${p.address}`]} />)}
        </div>
      )}
      <form onSubmit={submit} className="space-y-3 border-t border-slate-100 pt-4" noValidate>
        <p className="text-sm font-semibold text-slate-800">Nueva propuesta</p>
        <Field label="Descripción">
          <input className={inputClass} maxLength={64} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Impermeabilizar la azotea" />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Monto (USDC)">
            <input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="300.00" />
          </Field>
          <Field label="Pagar desde">
            <select className={inputClass} value={source} onChange={(e) => setSource(e.target.value as ProposalSource)}>
              <option value="Reserve">Fondo de reserva</option>
              <option value="Operating">Cuenta operativa</option>
            </select>
          </Field>
        </div>
        <VendorInput value={vendor} onChange={setVendor} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Enlace de la cotización">
            <input className={inputClass} maxLength={200} value={quote} onChange={(e) => setQuote(e.target.value)} placeholder="https://…" />
          </Field>
          <Field label="Cierre de la votación">
            <input type="date" className={inputClass} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </Field>
        </div>
        <InlineError msg={errors.proposal} />
        <Button type="submit" variant="secondary" className="w-full" disabled={busy === "proposal"}>
          {busy === "proposal" && <Spinner />} Crear propuesta
        </Button>
      </form>
    </FormCard>
  );
}

function CategoryForm({ data, mockSigner }: { data: CommunitySnapshot; mockSigner?: string }) {
  const ctx = useActionContext();
  const { busy, errors, run, fail } = useRunner();
  const [name, setName] = useState("");
  const [cap, setCap] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    const amt = parseUsdc(cap);
    if (!name.trim()) return fail("cat", "Escribe el nombre de la categoría.");
    if (!(amt > 0)) return fail("cat", "Escribe un límite mensual válido.");
    const exists = data.categories.some((x) => x.name === name.trim());
    const ok = await run("cat", () => setBudgetCategory(ctx, { name: name.trim(), monthlyCap: amt }, mockSigner), exists ? "Límite actualizado" : "Categoría creada");
    if (ok) {
      setName("");
      setCap("");
    }
  }

  return (
    <FormCard title="Categorías de presupuesto" subtitle="Configuración inicial: después de registrar apartamentos, los cambios se votan" onSubmit={submit}>
      <ul className="divide-y divide-slate-100 text-sm">
        {data.categories.map((x) => (
          <li key={x.address} className="flex justify-between py-2">
            <button type="button" className="text-left text-slate-800 hover:text-teal-700" onClick={() => { setName(x.name); setCap((x.monthlyCap / 1e6).toFixed(2)); }}>
              {x.name}
            </button>
            <span className="tabular-nums text-slate-600">{formatUsdc(x.monthlyCap)}/mes</span>
          </li>
        ))}
        <li className="flex justify-between py-2 text-slate-500">
          <span>Caja chica</span>
          <span className="tabular-nums">{formatUsdc(data.community.pettyCashCap)}/mes</span>
        </li>
      </ul>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Nombre">
          <input className={inputClass} maxLength={32} value={name} onChange={(e) => setName(e.target.value)} placeholder="Jardinería" />
        </Field>
        <Field label="Límite mensual (USDC)">
          <input className={inputClass} inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} placeholder="80.00" />
        </Field>
      </div>
      <InlineError msg={errors.cat} />
      <Button type="submit" variant="secondary" className="w-full" disabled={busy === "cat"}>
        {busy === "cat" && <Spinner />} Guardar categoría
      </Button>
    </FormCard>
  );
}

/** Budget governance: once there are units, caps only change through a resident vote. */
function BudgetProposalForm({ data, mockSigner }: { data: CommunitySnapshot; mockSigner?: string }) {
  const ctx = useActionContext();
  const now = useNow();
  const { busy, errors, run, fail } = useRunner();
  const c = data.community;
  const [target, setTarget] = useState<string>(data.categories[0]?.address ?? NEW_CATEGORY);
  const [newName, setNewName] = useState("");
  const [cap, setCap] = useState("");
  const [days, setDays] = useState("7");
  const pending = data.budgetProposals.filter((p) => !p.executed);

  const cat = data.categories.find((x) => x.address === target);
  const isPetty = target === PETTY;
  const isNew = target === NEW_CATEGORY;
  const currentCap = isPetty ? c.pettyCashCap : cat?.monthlyCap ?? 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const amt = parseUsdc(cap);
    const name = isPetty ? "" : isNew ? newName.trim() : cat?.name ?? "";
    if (!isPetty && !name) return fail("budget", "Escribe el nombre de la nueva categoría.");
    if (isNew && data.categories.some((x) => x.name === name)) return fail("budget", "Esa categoría ya existe: elígela en la lista.");
    if (!(amt >= 0) || (isNew && amt === 0)) return fail("budget", "Escribe un tope mensual válido, por ejemplo 450.00");
    if (!isNew && amt === currentCap) return fail("budget", "El nuevo tope es igual al actual.");
    const d = Number(days);
    if (!(d >= 1 && d <= 60)) return fail("budget", "La votación debe durar entre 1 y 60 días.");
    const label = isPetty ? "Caja chica" : name;
    const ok = await run(
      "budget",
      () =>
        createBudgetProposal(ctx, {
          categoryName: name, isPettyCash: isPetty, newCap: amt,
          deadline: Math.floor(Date.now() / 1000) + Math.round(d * 24 * 3600),
        }, mockSigner),
      `Propuesta creada: ${label} → ${formatUsdc(amt)}/mes. Los vecinos ya pueden votar.`,
    );
    if (ok) {
      setCap("");
      setNewName("");
    }
  }

  return (
    <FormCard title="Presupuesto mensual" subtitle="Los topes solo cambian con el voto de los vecinos">
      <ul className="divide-y divide-slate-100 text-sm">
        {data.categories.map((x) => (
          <li key={x.address} className="flex justify-between py-2">
            <button type="button" className="text-left text-slate-800 hover:text-teal-700" onClick={() => setTarget(x.address)}>
              {x.name}
            </button>
            <span className="tabular-nums text-slate-600">{formatUsdc(x.monthlyCap)}/mes</span>
          </li>
        ))}
        <li className="flex justify-between py-2">
          <button type="button" className="text-left text-slate-800 hover:text-teal-700" onClick={() => setTarget(PETTY)}>
            Caja chica
          </button>
          <span className="tabular-nums text-slate-600">{formatUsdc(c.pettyCashCap)}/mes</span>
        </li>
      </ul>

      {pending.length > 0 && (
        <div className="space-y-3">
          {pending.map((p) => {
            const approved = isProposalApproved(p, c.unitCount, c.quorumBps, now);
            return (
              <BudgetProposalCard key={p.address} proposal={p} unitCount={c.unitCount} quorumBps={c.quorumBps} now={now}>
                <Button
                  disabled={!approved || !!busy}
                  onClick={() => run(`apply-${p.address}`, () => executeBudgetProposal(ctx, p.address, mockSigner), `Nuevo tope aplicado: ${budgetProposalTitle(p)} ${formatUsdc(p.newCap)}/mes`)}
                >
                  {busy === `apply-${p.address}` && <Spinner />} {approved ? "Aplicar" : "Aún no aprobada"}
                </Button>
              </BudgetProposalCard>
            );
          })}
          {pending.map((p) => <InlineError key={p.address} msg={errors[`apply-${p.address}`]} />)}
        </div>
      )}

      <form onSubmit={submit} className="space-y-3 border-t border-slate-100 pt-4" noValidate>
        <p className="text-sm font-semibold text-slate-800">Proponer cambio de presupuesto</p>
        <Field label="Qué cambiar">
          <select className={inputClass} value={target} onChange={(e) => setTarget(e.target.value)}>
            <optgroup label="Categorías">
              {data.categories.map((x) => (
                <option key={x.address} value={x.address}>{x.name}</option>
              ))}
            </optgroup>
            <option value={PETTY}>Caja chica</option>
            <option value={NEW_CATEGORY}>+ Nueva categoría</option>
          </select>
        </Field>
        {isNew ? (
          <Field label="Nombre de la nueva categoría">
            <input className={inputClass} maxLength={32} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Jardinería" />
          </Field>
        ) : (
          <p className="text-xs text-slate-600 -mt-1">
            Tope actual: <b className="text-slate-900">{formatUsdc(currentCap)}</b>/mes
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Nuevo tope mensual (USDC)">
            <input className={inputClass} inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} placeholder="450.00" />
          </Field>
          <Field label="Duración de la votación (días)">
            <input className={inputClass} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} placeholder="7" />
          </Field>
        </div>
        <InlineError msg={errors.budget} />
        <Button type="submit" variant="secondary" className="w-full" disabled={busy === "budget"}>
          {busy === "budget" && <Spinner />} Proponer a los vecinos
        </Button>
      </form>
    </FormCard>
  );
}

function UnitForm({ data, mockSigner }: { data: CommunitySnapshot; mockSigner?: string }) {
  const ctx = useActionContext();
  const { busy, errors, run, fail } = useRunner();
  const [label, setLabel] = useState("");
  const [owner, setOwner] = useState("");
  const [pct, setPct] = useState("");
  const used = data.units.reduce((s, u) => s + u.aliquotBps, 0);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const bps = Math.round(Number(pct.replace(",", ".")) * 100);
    if (!label.trim()) return fail("unit", "Escribe el nombre del apartamento, por ejemplo “Apto 4A”.");
    if (!isPubkey(owner)) return fail("unit", "La wallet del propietario no es válida.");
    if (!(bps > 0)) return fail("unit", "Escribe una alícuota válida (en %).");
    const ok = await run("unit", () => addUnit(ctx, { label: label.trim(), owner: owner.trim(), aliquotBps: bps }, mockSigner), `${label.trim()} registrado`);
    if (ok) {
      setLabel("");
      setOwner("");
      setPct("");
    }
  }

  return (
    <FormCard title="Apartamentos" subtitle={`${data.units.length} registrados · alícuotas asignadas ${bpsToPercent(used)} de 100%`} onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Apartamento">
          <input className={inputClass} maxLength={16} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Apto 4A" />
        </Field>
        <Field label="Alícuota (%)">
          <input className={inputClass} inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} placeholder={bpsToPercent(Math.max(0, 10000 - used)).replace("%", "")} />
        </Field>
      </div>
      <Field label="Wallet del propietario">
        <input className={`${inputClass} font-mono`} value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Dirección de Solana" />
      </Field>
      <InlineError msg={errors.unit} />
      <Button type="submit" variant="secondary" className="w-full" disabled={busy === "unit"}>
        {busy === "unit" && <Spinner />} Agregar apartamento
      </Button>
    </FormCard>
  );
}

function AdvanceMonth({ data, mockSigner }: { data: CommunitySnapshot; mockSigner?: string }) {
  const ctx = useActionContext();
  const { busy, errors, run } = useRunner();
  const [confirm, setConfirm] = useState(false);
  const c = data.community;
  const pending = data.units.filter((u) => u.lastPaidPeriod < c.currentPeriod).length;
  return (
    <FormCard title="Cerrar el mes" subtitle={`Pasar de ${periodLabel(c.currentPeriod)} a ${periodLabel(c.currentPeriod + 1)}`}>
      <p className="text-sm text-slate-600">
        Se reinicia la caja chica y los límites por categoría. {pending > 0 && <b className="text-amber-700">{pending} apartamento(s) quedarán morosos.</b>}
      </p>
      <InlineError msg={errors.advance} />
      {confirm ? (
        <div className="flex gap-2">
          <Button className="flex-1" disabled={busy === "advance"} onClick={async () => { await run("advance", () => advancePeriod(ctx, mockSigner), `Nuevo mes: ${periodLabel(c.currentPeriod + 1)}`); setConfirm(false); }}>
            {busy === "advance" && <Spinner />} Sí, avanzar mes
          </Button>
          <Button variant="secondary" onClick={() => setConfirm(false)}>Cancelar</Button>
        </div>
      ) : (
        <Button variant="secondary" className="w-full" onClick={() => setConfirm(true)}>Avanzar al siguiente mes</Button>
      )}
    </FormCard>
  );
}
