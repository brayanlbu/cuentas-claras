"use client";

import dynamic from "next/dynamic";

// Rendered client-side only to avoid hydration mismatches (wallet state lives in the browser).
const WalletMultiButton = dynamic(
  async () => (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false, loading: () => <div className="h-[38px] w-[150px] rounded-full bg-slate-200 animate-pulse" /> },
);

export default function WalletButton() {
  return <WalletMultiButton>Conectar wallet</WalletMultiButton>;
}
