export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { verifyAdminPin } from "@/lib/auth-helpers";
import { COLLECTIONS, CONFIG_DOC_ID } from "@/constants";
import { FieldValue } from "firebase-admin/firestore";
import { randomUUID } from "crypto";

// ── Helpers ──────────────────────────────────────────────────────────────────

function serializeDoc(doc: FirebaseFirestore.DocumentSnapshot) {
  const data = doc.data() ?? {};
  return {
    id: doc.id,
    ...data,
    createdAt: data.createdAt?.toMillis?.() ?? null,
    updatedAt: data.updatedAt?.toMillis?.() ?? null,
  };
}

// ── GET /api/turf/sessions — list all sessions ────────────────────────────────

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const dateFilter = url.searchParams.get("date");
    const statusFilter = url.searchParams.get("status");

    let q = adminDb
      .collection(COLLECTIONS.TURF_SESSIONS)
      .orderBy("turfDate", "desc") as FirebaseFirestore.Query;

    if (dateFilter) q = q.where("turfDate", "==", dateFilter);
    if (statusFilter) q = q.where("status", "==", statusFilter);

    const snap = await q.get();
    const sessions = snap.docs.map(serializeDoc);

    return NextResponse.json({ success: true, data: sessions });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch sessions.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// ── POST /api/turf/sessions — create session + payment records ────────────────

export async function POST(request: NextRequest) {
  try {
    verifyAdminPin(request);

    const body = await request.json();
    const { turfDate, totalAmount, members, memberCount } = body;

    // Validation
    if (!turfDate || typeof turfDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(turfDate)) {
      return NextResponse.json(
        { success: false, error: "Valid turf date (YYYY-MM-DD) is required." },
        { status: 400 }
      );
    }
    if (!totalAmount || typeof totalAmount !== "number" || totalAmount <= 0) {
      return NextResponse.json(
        { success: false, error: "Total amount must be greater than zero." },
        { status: 400 }
      );
    }

    let finalMembers = [];
    if (Array.isArray(members) && members.length > 0) {
      finalMembers = members;
    } else if (typeof memberCount === "number" && memberCount > 0) {
      let confirmedNames: string[] = [];
      try {
        const configSnap = await adminDb.collection(COLLECTIONS.CONFIG).doc(CONFIG_DOC_ID).get();
        const currentEventId = configSnap.data()?.currentEventId;
        if (currentEventId) {
          const regsSnap = await adminDb
            .collection(COLLECTIONS.EVENTS)
            .doc(currentEventId)
            .collection(COLLECTIONS.REGISTRATIONS)
            .where("status", "==", "confirmed")
            .orderBy("position", "asc")
            .get();
          confirmedNames = regsSnap.docs.map(doc => doc.data().playerName || "");
        }
      } catch (err) {
        console.error("Failed to fetch confirmed players for split payment:", err);
      }

      for (let i = 1; i <= memberCount; i++) {
        const name = confirmedNames[i - 1] || `Player ${i}`;
        finalMembers.push({
          id: `player-${i}-${Date.now()}`,
          name: name,
        });
      }
    } else {
      return NextResponse.json(
        { success: false, error: "At least one member or a valid player count must be selected." },
        { status: 400 }
      );
    }

    // Duplicate check
    const existingSnap = await adminDb
      .collection(COLLECTIONS.TURF_SESSIONS)
      .where("turfDate", "==", turfDate)
      .get();

    const confirmDuplicate = request.headers.get("X-Confirm-Duplicate");
    if (!existingSnap.empty && confirmDuplicate !== "true") {
      return NextResponse.json(
        {
          success: false,
          error: "DUPLICATE_DATE",
          message: `A session already exists for ${turfDate}. Confirm to proceed.`,
        },
        { status: 409 }
      );
    }

    const perPersonAmount =
      Math.round((totalAmount / finalMembers.length) * 100) / 100;
    const sessionId = randomUUID();
    const now = FieldValue.serverTimestamp();

    const batch = adminDb.batch();

    const sessionRef = adminDb
      .collection(COLLECTIONS.TURF_SESSIONS)
      .doc(sessionId);
    batch.set(sessionRef, {
      turfDate,
      totalAmount,
      perPersonAmount,
      memberCount: finalMembers.length,
      members: finalMembers,
      status: "open",
      createdAt: now,
      updatedAt: now,
    });

    for (const member of finalMembers) {
      const paymentId = randomUUID();
      const paymentRef = sessionRef
        .collection(COLLECTIONS.TURF_PAYMENTS)
        .doc(paymentId);
      batch.set(paymentRef, {
        sessionId,
        turfDate,
        memberId: member.id,
        memberName: member.name,
        amount: perPersonAmount,
        status: "pending",
        paidDate: null,
        paymentMethod: null,
        notes: null,
        selfReported: false,
        createdAt: now,
        updatedAt: now,
      });
    }

    await batch.commit();

    return NextResponse.json({
      success: true,
      data: { id: sessionId, turfDate, totalAmount, perPersonAmount, memberCount: finalMembers.length },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create session.";
    const isClient = ["required", "must be", "at least", "valid"].some((s) =>
      message.toLowerCase().includes(s)
    );
    return NextResponse.json(
      { success: false, error: message },
      { status: isClient ? 400 : 500 }
    );
  }
}
