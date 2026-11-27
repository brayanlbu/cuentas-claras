import { PublicKey } from "@solana/web3.js";

/** Deterministic, valid-looking fake public keys for mock data. NOT real wallets, no private keys. */
export function mockKey(n: number): string {
  const bytes = new Uint8Array(32);
  let x = (n * 2654435761) >>> 0;
  for (let i = 0; i < 32; i++) {
    x = (x * 1103515245 + 12345) >>> 0;
    bytes[i] = (x >>> 16) & 0xff;
  }
  return new PublicKey(bytes).toBase58();
}
