import { useEffect, useState } from "react";
import { api, HUB_URL } from "./api";

export interface HubInfo {
  publicUrl: string;
  endpoints: { mcp: string; a2a: string; agentCard: string };
  version: string;
}

let infoCache: Promise<HubInfo> | null = null;

/** Hub public URL/endpoints (falls back to the current origin when the backend is unreachable). */
export function useHubInfo(): HubInfo {
  const fallback: HubInfo = {
    publicUrl: HUB_URL,
    endpoints: { mcp: `${HUB_URL}/mcp`, a2a: `${HUB_URL}/a2a`, agentCard: `${HUB_URL}/.well-known/agent-card.json` },
    version: "",
  };
  const [info, setInfo] = useState<HubInfo>(fallback);
  useEffect(() => {
    infoCache ??= api<HubInfo>("/api/info");
    infoCache.then(setInfo).catch(() => {
      infoCache = null;
    });
  }, []);
  return info;
}

export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    api<T>(path)
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, tick, ...deps]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}
