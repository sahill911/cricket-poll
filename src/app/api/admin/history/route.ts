export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { verifyAdminPin } from "@/lib/auth-helpers";
import { COLLECTIONS } from "@/constants";

// ── GET /api/admin/history — all past events with registration counts ─────────

export async function GET(request: NextRequest) {
  try {
    verifyAdminPin(request);

    const url = new URL(request.url);
    const eventId = url.searchParams.get("eventId");

    // If a specific eventId is given, return that event's registrations
    if (eventId) {
      const regsSnap = await adminDb
        .collection(COLLECTIONS.EVENTS).doc(eventId)
        .collection(COLLECTIONS.REGISTRATIONS)
        .orderBy("position", "asc")
        .get();

      const registrations = regsSnap.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          ...d,
          registeredAt: d.registeredAt?.toMillis?.() ?? null,
          cancelledAt: d.cancelledAt?.toMillis?.() ?? null,
        };
      });

      return NextResponse.json({ success: true, data: registrations });
    }

    // Return all events (summary only)
    const eventsSnap = await adminDb
      .collection(COLLECTIONS.EVENTS)
      .orderBy("createdAt", "desc")
      .get();

    const events = eventsSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        weekLabel: d.weekLabel ?? "",
        status: d.status ?? "closed",
        confirmedCount: d.confirmedCount ?? 0,
        waitingCount: d.waitingCount ?? 0,
        playerLimit: d.playerLimit ?? 16,
        waitlistLimit: d.waitlistLimit ?? 2,
        createdAt: d.createdAt?.toMillis?.() ?? null,
        updatedAt: d.updatedAt?.toMillis?.() ?? null,
        registrationOpensAt: d.registrationOpensAt?.toMillis?.() ?? null,
      };
    });

    return NextResponse.json({ success: true, data: events });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch history.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
