"use client";

import { useCallback, useEffect, useState } from "react";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { getCommunitySnapshot, onDataChange, type ActionContext } from "./data";
import type { CommunitySnapshot } from "./types";

/** Loads the snapshot for `period` (undefined = current) and reloads after any action. */
export function useSnapshot(period?: number) {
  const [data, setData] = useState<CommunitySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    getCommunitySnapshot(period)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(String(e?.message ?? e)));
  }, [period]);
  useEffect(() => {
    reload();
    return onDataChange(reload);
  }, [reload]);
  return { data, error, reload };
}

export function useActionContext(): ActionContext {
  const wallet = useAnchorWallet();
  const { connection } = useConnection();
  return { wallet, connection };
}

/** Current unix time in seconds, refreshed every 30s (client only; 0 during SSR). */
export function useNow(): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
