"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import type { ProgressDTO } from "@/lib/server/tracker";

/** Loads the authorized progress snapshot; redirects to the landing page when the session is gone. Refreshes on tab focus. */
export function useProgress() {
  const router = useRouter();
  const [progress, setProgress] = useState<ProgressDTO | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(async () => {
    const r = await api<ProgressDTO>("/api/tracker/progress");
    if (r.status === 401) {
      router.replace("/");
      return null;
    }
    if (r.ok && r.data) {
      setProgress(r.data);
      setState("ready");
      return r.data;
    }
    setState((s) => (s === "ready" ? s : "error"));
    return null;
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount of authorized progress
    void load();
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const retry = () => {
    setState("loading");
    void load();
  };
  return { progress, state, reload: load, retry };
}
