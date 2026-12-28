export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/constants";
import { FieldValue } from "firebase-admin/firestore";

// ── POST /api/turf/pay — member self-marks their payment as paid ──────────────
// Public endpoint — no admin PIN required.
// Members identify themselves by sessionId + paymentId (given to them on the page).

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sessionId, paymentId, memberName, playerName } = body;

    if (!sessionId || typeof sessionId !== "string") {
      return NextResponse.json(
        { success: false, error: "Session ID is required." },
        { status: 400 }
      );
    }
    if (!paymentId || typeof paymentId !== "string") {
      return NextResponse.json(
        { success: false, error: "Payment ID is required." },
        { status: 400 }
      );
    }

    const name: unknown = memberName || playerName || "";
    if (typeof name !== "string") {
      return NextResponse.json(
        { success: false, error: "Member name must be text." },
        { status: 400 }
      );
    }

    const paymentRef = adminDb
      .collection(COLLECTIONS.TURF_SESSIONS).doc(sessionId)
      .collection(COLLECTIONS.TURF_PAYMENTS).doc(paymentId);

    const snap = await paymentRef.get();
    if (!snap.exists) {
      return NextResponse.json(
        { success: false, error: "Payment record not found. Please contact admin." },
        { status: 404 }
      );
    }

    const today = new Date().toISOString().split("T")[0];
    const newName = name.trim();

    const updates = {
      ...(newName ? { memberName: newName } : {}),
      status: "paid",
      paidDate: today,
      paymentMethod: "UPI / GPay",
      selfReported: true,
      updatedAt: FieldValue.serverTimestamp(),
    };

    await paymentRef.update(updates);

    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to mark as paid.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
