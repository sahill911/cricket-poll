export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { verifyAdminPin } from "@/lib/auth-helpers";
import { COLLECTIONS } from "@/constants";
import { FieldValue } from "firebase-admin/firestore";

// ── PATCH /api/turf/sessions/[sessionId]/payments/[paymentId] ─────────────────
// Admin can mark any payment as paid or pending, add notes, etc.

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string; paymentId: string }> }
) {
  try {
    verifyAdminPin(request);
    const { sessionId, paymentId } = await params;

    const body = await request.json();
    const { status, paidDate, paymentMethod, notes } = body;

    if (status && !["pending", "paid"].includes(status)) {
      return NextResponse.json(
        { success: false, error: 'Status must be "pending" or "paid".' },
        { status: 400 }
      );
    }

    const paymentRef = adminDb
      .collection(COLLECTIONS.TURF_SESSIONS).doc(sessionId)
      .collection(COLLECTIONS.TURF_PAYMENTS).doc(paymentId);

    const snap = await paymentRef.get();
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: "Payment not found." }, { status: 404 });
    }

    const updates: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (status !== undefined) updates.status = status;
    if (paidDate !== undefined) updates.paidDate = paidDate;
    if (paymentMethod !== undefined) updates.paymentMethod = paymentMethod;
    if (notes !== undefined) updates.notes = notes;
    // Admin override clears selfReported flag
    if (status !== undefined) updates.selfReported = false;

    await paymentRef.update(updates);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update payment.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
