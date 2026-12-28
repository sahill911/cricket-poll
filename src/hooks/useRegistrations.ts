"use client";

import { useState, useEffect } from "react";
import { collection, query, where, orderBy, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { Registration } from "@/types";
import { COLLECTIONS } from "@/constants";

interface UseRegistrationsReturn {
  confirmed: Registration[];
  waiting: Registration[];
  loading: boolean;
  error: string | null;
}

export function useRegistrations(eventId: string | undefined): UseRegistrationsReturn {
  const [snapshot, setSnapshot] = useState<(UseRegistrationsReturn & { eventId: string }) | null>(null);

  useEffect(() => {
    if (!eventId) return;
    const subscribedEvent = eventId;
    const regsRef = collection(db, COLLECTIONS.EVENTS, eventId, COLLECTIONS.REGISTRATIONS);
    let active = true;
    const lists: Partial<Record<"confirmed" | "waiting", Registration[]>> = {};
    let error: string | null = null;

    function publish() {
      if (!active) return;
      setSnapshot({
        eventId: subscribedEvent,
        confirmed: lists.confirmed ?? [],
        waiting: lists.waiting ?? [],
        loading: !error && (!lists.confirmed || !lists.waiting),
        error,
      });
    }

    function listen(status: "confirmed" | "waiting") {
      const registrations = query(regsRef, where("status", "==", status), orderBy("position", "asc"));
      return onSnapshot(registrations, (snap) => {
        lists[status] = snap.docs.map((d) => ({ registrationId: d.id, ...d.data() } as Registration));
        publish();
      }, (err) => {
        console.error("Registration snapshot error:", err);
        error = "Could not load registrations.";
        publish();
      });
    }

    const unsubscribeConfirmed = listen("confirmed");
    const unsubscribeWaiting = listen("waiting");
    return () => {
      active = false;
      unsubscribeConfirmed();
      unsubscribeWaiting();
    };
  }, [eventId]);

  if (snapshot && snapshot.eventId === eventId) return snapshot;
  return { confirmed: [], waiting: [], loading: Boolean(eventId), error: null };
}
