/** Frontend configuration. Values can be overridden with NEXT_PUBLIC_* env vars (see .env.example). */

export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";

export const CLUSTER = "devnet";

/** Set NEXT_PUBLIC_USE_MOCK=true to serve in-memory demo data instead of reading the chain. */
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "true";

// Defaults point at the devnet demo building created by scripts/seed.ts.
export const PROGRAM_ID =
  process.env.NEXT_PUBLIC_PROGRAM_ID || "HEv5VLoD82FP3GDVFaK8cfVMCSA6KNBbCTa1VBSxQ4ym";
export const COMMUNITY_ADDRESS =
  process.env.NEXT_PUBLIC_COMMUNITY_ADDRESS || "GsUSMpP12y8M83fC3irAPN8hQ96Pf6PDFk72DLdC3eVY";

export const USDC_DECIMALS = 6;
export const CURRENCY_LABEL = "USDC (devnet)";

/**
 * Calendar month of period 1 (the program only stores a period index).
 * Period N is shown as PERIOD_ONE_MONTH + N - 1.
 */
export const PERIOD_ONE_YEAR = Number(process.env.NEXT_PUBLIC_PERIOD_ONE_YEAR || 2026);
export const PERIOD_ONE_MONTH = Number(process.env.NEXT_PUBLIC_PERIOD_ONE_MONTH || 11); // 1-12 (11 = noviembre)
