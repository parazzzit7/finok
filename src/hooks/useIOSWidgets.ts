"use client";

import { useEffect, useRef } from "react";
import type { FinanceState } from "@/lib/types";
import { buildFinOKWidgetSnapshot } from "@/lib/iosWidgetSnapshot";
import { configureFinOKWidgetRemoteUpdates, isIOSNativeHost, subscribeToFinOKDeepLinks, writeFinOKWidgetSnapshot } from "@/lib/iosWidgetBridge";

const WIDGET_SYNC_DEBOUNCE_MS = 800;

export function useIOSWidgetSync(state: FinanceState, ready: boolean, syncKey = "") {
  const revision = useRef(0);
  const lastWrittenPayload = useRef("");
  useEffect(() => {
    if (!ready || !isIOSNativeHost()) return;
    const currentRevision = ++revision.current;
    const timer = window.setTimeout(() => {
      if (currentRevision !== revision.current) return;
      const snapshot = buildFinOKWidgetSnapshot(state);
      const payload = JSON.stringify({ localDate: snapshot.localDate, todayExpenses: snapshot.todayExpenses, accounts: snapshot.accounts });
      if (payload === lastWrittenPayload.current) return;
      void writeFinOKWidgetSnapshot(snapshot).then(written => {
        if (written) lastWrittenPayload.current = payload;
      }).catch(() => undefined);
    }, WIDGET_SYNC_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [ready, state]);

  useEffect(() => {
    if (!ready || !syncKey || !isIOSNativeHost()) return;
    void configureFinOKWidgetRemoteUpdates(syncKey).catch(() => undefined);
  }, [ready, syncKey]);
}

export function useIOSDeepLinks(onOpen: (url: string) => void) {
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  useEffect(() => {
    let cancelled = false;
    let listener: Awaited<ReturnType<typeof subscribeToFinOKDeepLinks>>;
    void subscribeToFinOKDeepLinks(url => {
      if (!cancelled) onOpenRef.current(url);
    }).then(handle => {
      if (cancelled) void handle?.remove();
      else listener = handle;
    }).catch(() => undefined);
    return () => {
      cancelled = true;
      void listener?.remove();
    };
  }, []);
}
