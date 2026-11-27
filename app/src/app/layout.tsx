import type { Metadata, Viewport } from "next";
import "./globals.css";
import Providers from "@/components/Providers";
import Header from "@/components/Header";

export const metadata: Metadata = {
  title: "Cuentas Claras — Finanzas del condominio on-chain",
  description:
    "Cuentas claras para tu condominio: cada cuota y cada gasto on-chain, aprobado por vecinos y pagado directo al proveedor.",
};

export const viewport: Viewport = {
  themeColor: "#0f766e",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Providers>
          <Header />
          <main className="flex-1 w-full max-w-5xl mx-auto px-4 pb-16 pt-4 sm:pt-6">{children}</main>
          <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500 px-4">
            Cuentas Claras · Montos en USDC (devnet) · Datos públicos en Solana
          </footer>
        </Providers>
      </body>
    </html>
  );
}
