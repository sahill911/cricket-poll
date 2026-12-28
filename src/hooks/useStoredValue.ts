"use client";

import { useCallback, useSyncExternalStore } from "react";

const changed = "cricket-storage-changed";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changed, listener);
  };
}

function serverSnapshot() {
  return null;
}

// Read primitive snapshots so repeated reads of the same value are stable.
// Native storage events only notify other documents.
export function useStoredValue(area: "localStorage" | "sessionStorage", key: string) {
  const value = useSyncExternalStore(subscribe, () => {
    try {
      return window[area].getItem(key);
    } catch {
      return null;
    }
  }, serverSnapshot);

  const update = useCallback((next: string | null) => {
    if (next === null) window[area].removeItem(key);
    else window[area].setItem(key, next);
    window.dispatchEvent(new Event(changed));
  }, [area, key]);

  return [value, update] as const;
}

export function useAdminPin() {
  return useStoredValue("sessionStorage", "cricket_admin_pin");
}
