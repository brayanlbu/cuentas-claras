"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import WalletButton from "./WalletButton";

const NAV = [
  { href: "/", label: "Recibo" },
  { href: "/vecino", label: "Vecino" },
  { href: "/admin", label: "Administración" },
];

export default function Header() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2 shrink-0">
          <span className="grid place-items-center h-8 w-8 rounded-lg bg-teal-700 text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
              <path d="M9 9l2 2 4-4" />
            </svg>
          </span>
          <span className="font-bold tracking-tight text-slate-900 hidden sm:inline">Cuentas Claras</span>
        </Link>
        <nav className="hidden md:flex items-center gap-1">
          {NAV.map((n) => (
            <NavLink key={n.href} {...n} active={path === n.href} />
          ))}
        </nav>
        <WalletButton />
      </div>
      <nav className="md:hidden flex border-t border-slate-100 px-2">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className={`flex-1 text-center py-2 text-sm font-medium border-b-2 ${
              path === n.href ? "border-teal-700 text-teal-800" : "border-transparent text-slate-500"
            }`}
          >
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

function NavLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={`px-3 py-1.5 rounded-full text-sm font-medium transition ${
        active ? "bg-teal-50 text-teal-800" : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
      }`}
    >
      {label}
    </Link>
  );
}
