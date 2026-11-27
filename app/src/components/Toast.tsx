"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { explorerTx } from "@/lib/format";
import { USE_MOCK } from "@/lib/config";

type Kind = "success" | "error";
interface Toast {
  id: number;
  kind: Kind;
  message: string;
  signature?: string;
}

const Ctx = createContext<(kind: Kind, message: string, signature?: string) => void>(() => {});

export function useToast() {
  return useContext(Ctx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: Kind, message: string, signature?: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, message, signature }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 7000 : 5000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="fixed z-50 bottom-4 inset-x-4 sm:left-auto sm:right-4 sm:w-96 flex flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl px-4 py-3 shadow-lg text-sm border ${
              t.kind === "success" ? "bg-white border-emerald-200 text-slate-800" : "bg-red-50 border-red-200 text-red-800"
            }`}
          >
            <div className="flex gap-2">
              <span aria-hidden>{t.kind === "success" ? "✅" : "⛔"}</span>
              <div>
                <p className="font-medium">{t.message}</p>
                {t.signature && !USE_MOCK && (
                  <a href={explorerTx(t.signature)} target="_blank" rel="noreferrer" className="text-teal-700 underline text-xs">
                    Ver transacción en Solana Explorer
                  </a>
                )}
                {t.signature && USE_MOCK && <p className="text-xs text-slate-500">Modo demo: transacción simulada</p>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
