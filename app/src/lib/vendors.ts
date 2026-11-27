/**
 * Display names for known vendor wallets (address -> label).
 * TODO(chain): replace the mock keys with the vendor pubkeys created by scripts/seed.ts.
 */
import { mockKey } from "./mockKeys";

export const VENDOR_LABELS: Record<string, string> = {
  [mockKey(101)]: "Seguridad Zuliana C.A.",
  [mockKey(102)]: "Limpiezas del Lago",
  [mockKey(103)]: "Ascensores Maracaibo",
  [mockKey(104)]: "Corpoelec",
  [mockKey(105)]: "Ferretería La Limpia",
  [mockKey(106)]: "Bombas Maracaibo C.A.",
};
