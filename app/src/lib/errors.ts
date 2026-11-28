/**
 * Maps program / wallet errors to friendly Spanish messages.
 * Error names and order mirror programs/cuentas-claras/src/error.rs (Anchor custom codes start at 6000).
 */

export const PROGRAM_ERRORS = [
  "Unauthorized",
  "BudgetCapExceeded",
  "PettyCashCapExceeded",
  "AlreadyPaidThisPeriod",
  "AlreadyVoted",
  "VotingClosed",
  "ProposalNotApproved",
  "ProposalAlreadyExecuted",
  "ReceiptRequired",
  "InsufficientVaultFunds",
  "InvalidText",
  "InvalidBps",
  "AliquotOverflow",
  "InvalidAmount",
  "InvalidDeadline",
  "InvalidVendor",
  "MathOverflow",
  "BudgetChangeRequiresVote",
  "VotingStillOpen",
] as const;

export type ProgramErrorName = (typeof PROGRAM_ERRORS)[number];

export interface ErrorContext {
  /** Category name, used by BudgetCapExceeded. */
  categoryName?: string;
}

export function friendlyMessage(name: ProgramErrorName, ctx: ErrorContext = {}): string {
  switch (name) {
    case "Unauthorized":
      return "Solo la administración del condominio puede hacer esto.";
    case "BudgetCapExceeded":
      return ctx.categoryName
        ? `Este gasto supera el presupuesto de ${ctx.categoryName} para este mes.`
        : "Este gasto supera el presupuesto de la categoría para este mes.";
    case "PettyCashCapExceeded":
      return "Este gasto supera el límite de caja chica de este mes.";
    case "AlreadyPaidThisPeriod":
      return "Esta unidad ya pagó la cuota de este mes.";
    case "AlreadyVoted":
      return "Tu apartamento ya votó en esta propuesta.";
    case "VotingClosed":
      return "La votación de esta propuesta ya cerró.";
    case "ProposalNotApproved":
      return "La propuesta todavía no está aprobada por los vecinos.";
    case "ProposalAlreadyExecuted":
      return "Esta propuesta ya fue ejecutada y pagada.";
    case "ReceiptRequired":
      return "Debes adjuntar el enlace de la factura o recibo.";
    case "InsufficientVaultFunds":
      return "La bóveda no tiene fondos suficientes para este pago.";
    case "InvalidText":
      return "Algún texto está vacío o es demasiado largo.";
    case "InvalidBps":
      return "El porcentaje indicado no es válido.";
    case "AliquotOverflow":
      return "La suma de alícuotas de todas las unidades no puede superar 100%.";
    case "InvalidAmount":
      return "El monto debe ser mayor que cero.";
    case "InvalidDeadline":
      return "La fecha límite debe ser en el futuro.";
    case "InvalidVendor":
      return "La cuenta del proveedor no es válida para USDC (devnet).";
    case "MathOverflow":
      return "El monto es demasiado grande.";
    case "BudgetChangeRequiresVote":
      return "Los cambios de presupuesto ahora se aprueban por votación de los vecinos. Crea una propuesta de presupuesto.";
    case "VotingStillOpen":
      return "El depósito del voto se puede recuperar cuando la propuesta se ejecute o termine la votación.";
  }
}

/** Extracts the program error name from an Anchor / web3 error, if any. */
export function programErrorName(err: unknown): ProgramErrorName | null {
  const e = err as {
    error?: { errorCode?: { code?: string; number?: number } };
    code?: number;
    logs?: string[];
    message?: string;
  };
  const code = e?.error?.errorCode?.code;
  if (code && (PROGRAM_ERRORS as readonly string[]).includes(code)) return code as ProgramErrorName;

  const num = e?.error?.errorCode?.number ?? (typeof e?.code === "number" ? e.code : undefined);
  if (num !== undefined && num >= 6000 && num < 6000 + PROGRAM_ERRORS.length) return PROGRAM_ERRORS[num - 6000];

  const text = [e?.message ?? String(err), ...(e?.logs ?? [])].join("\n");
  for (const name of PROGRAM_ERRORS) {
    if (new RegExp(`\\b${name}\\b`).test(text)) return name;
  }
  const hex = text.match(/custom program error: 0x([0-9a-f]+)/i);
  if (hex) {
    const n = parseInt(hex[1], 16) - 6000;
    if (n >= 0 && n < PROGRAM_ERRORS.length) return PROGRAM_ERRORS[n];
  }
  return null;
}

/** Any error -> Spanish message suitable for a toast/alert. */
export function friendlyError(err: unknown, ctx: ErrorContext = {}): string {
  const name = programErrorName(err);
  if (name) return friendlyMessage(name, ctx);
  const msg = (err as { message?: string })?.message ?? String(err);
  if (/user rejected|rejected the request/i.test(msg)) return "Cancelaste la transacción en tu wallet.";
  if (/not connected|WalletNotConnected/i.test(msg)) return "Conecta tu wallet para continuar.";
  if (/insufficient (funds|lamports)|0x1\b/i.test(msg)) return "Tu wallet no tiene saldo suficiente (USDC o SOL para la comisión).";
  if (/blockhash|timed? ?out|Failed to fetch|429/i.test(msg)) return "La red de Solana no respondió. Intenta de nuevo en unos segundos.";
  return `Ocurrió un error inesperado: ${msg.slice(0, 140)}`;
}

/** Throws an error shaped like an Anchor error (used by the mock layer). */
export function programError(name: ProgramErrorName): Error {
  const err = new Error(`AnchorError: Error Code: ${name}. Error Number: ${6000 + PROGRAM_ERRORS.indexOf(name)}.`);
  Object.assign(err, { error: { errorCode: { code: name, number: 6000 + PROGRAM_ERRORS.indexOf(name) } } });
  return err;
}
