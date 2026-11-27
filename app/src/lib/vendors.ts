/**
 * Display names for known vendor wallets (address -> label).
 * On-chain names come from demo-devnet.json, written by scripts/seed.ts.
 */
import demo from "./demo-devnet.json";
import { mockKey } from "./mockKeys";

const MOCK_LABELS: Record<string, string> = {
  [mockKey(101)]: "Seguridad Zuliana C.A.",
  [mockKey(102)]: "Limpiezas del Lago",
  [mockKey(103)]: "Ascensores Maracaibo",
  [mockKey(104)]: "Corpoelec",
  [mockKey(105)]: "Ferretería La Limpia",
  [mockKey(106)]: "Bombas Maracaibo C.A.",
};

export const VENDOR_LABELS: Record<string, string> = {
  ...MOCK_LABELS,
  ...(demo.vendors as Record<string, string>),
};
