"use client";

import { useMemo, useCallback } from "react";
import { useStoredValue } from "./useStoredValue";
import type { LocalPlayerState } from "@/types";

const LS_KEY = "cricket_registration";

interface UsePlayerReturn {
  localState: LocalPlayerState | null;
  registerPlayer: (playerName: string, eventId: string) => Promise<{ success: boolean; error?: string }>;
  cancelPlayer: () => Promise<{ success: boolean; error?: string }>;
  clearLocalState: () => void;
}

/**
 * Manages the player's registration state in localStorage.
 * No Firebase Auth — players just enter a name.
 *
 * localStorage key: "cricket_registration"
 * Value: { playerName, registrationId, eventId, status, position }
 *
 * If the stored eventId differs from the current event, we ignore it
 * (they registered for a previous week).
 */
export function usePlayer(currentEventId: string | null | undefined): UsePlayerReturn {
  const [raw, save] = useStoredValue("localStorage", LS_KEY);
  const localState = useMemo(() => {
    if (!raw || !currentEventId) return null;
    try {
      const parsed: LocalPlayerState = JSON.parse(raw);
      return parsed?.eventId === currentEventId ? parsed : null;
    } catch {
      return null;
    }
  }, [raw, currentEventId]);

  const registerPlayer = useCallback(async (playerName: string, eventId: string) => {
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerName: playerName.trim() }),
      });
      const data = await res.json();

      if (!data.success) {
        return { success: false, error: data.error ?? "Registration failed." };
      }

      const state: LocalPlayerState = {
        playerName: playerName.trim(),
        registrationId: data.data.registrationId,
        eventId,
        status: data.data.status,
        position: data.data.position,
      };
      save(JSON.stringify(state));
      return { success: true };
    } catch {
      return { success: false, error: "Network error. Please try again." };
    }
  }, [save]);

  const cancelPlayer = useCallback(async () => {
    if (!localState) return { success: false, error: "No active registration found." };
    try {
      const res = await fetch("/api/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId: localState.registrationId }),
      });
      const data = await res.json();

      if (!data.success) {
        return { success: false, error: data.error ?? "Cancellation failed." };
      }

      save(null);
      return { success: true };
    } catch {
      return { success: false, error: "Network error. Please try again." };
    }
  }, [localState, save]);

  const clearLocalState = useCallback(() => {
    save(null);
  }, [save]);

  return { localState, registerPlayer, cancelPlayer, clearLocalState };
}
