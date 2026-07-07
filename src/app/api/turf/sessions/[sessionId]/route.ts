export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { verifyAdminPin } from "@/lib/auth-helpers";
import { COLLECTIONS } from "@/constants";
import { FieldValue } from "firebase-admin/firestore";

function serialize(doc: FirebaseFirestore.DocumentSnapshot) {
  const d = doc.data() ?? {};
  return {
    id: doc.id,
    ...d,
    createdAt: d.createdAt?.toMillis?.() ?? null,
    updatedAt: d.updatedAt?.toMillis?.() ?? null,
  };
}

// ── GET /api/turf/sessions/[sessionId] ───────────────────────────────────────

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  try {
    const { sessionId } = await params;
    const sessionRef = adminDb.collection(COLLECTIONS.TURF_SESSIONS).doc(sessionId);
    const sessionSnap = await sessionRef.get();

    if (!sessionSnap.exists) {
      return NextResponse.json({ success: false, error: "Session not found." }, { status: 404 });
    }

    const paymentsSnap = await sessionRef
      .collection(COLLECTIONS.TURF_PAYMENTS)
      .orderBy("memberName", "asc")
      .get();

    const payments = paymentsSnap.docs.map(serialize);

    return NextResponse.json({
      success: true,
      data: { ...serialize(sessionSnap), payments },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch session.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// ── PATCH /api/turf/sessions/[sessionId] ─────────────────────────────────────

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  try {
    verifyAdminPin(request);
    const { sessionId } = await params;
    const body = await request.json();

    const sessionRef = adminDb.collection(COLLECTIONS.TURF_SESSIONS).doc(sessionId);
    const sessionSnap = await sessionRef.get();
    if (!sessionSnap.exists) {
      return NextResponse.json({ success: false, error: "Session not found." }, { status: 404 });
    }

    const sessionData = sessionSnap.data()!;
    const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };

    if (typeof body.status === "string") {
      updates.status = body.status;
    }

    if (typeof body.totalAmount === "number") {
      if (body.totalAmount <= 0) {
        return NextResponse.json(
          { success: false, error: "Total amount must be greater than zero." },
          { status: 400 }
        );
      }

      const memberCount: number =
        Array.isArray(body.members) ? body.members.length : sessionData.memberCount;
      const perPersonAmount = Math.round((body.totalAmount / memberCount) * 100) / 100;

      updates.totalAmount = body.totalAmount;
      updates.perPersonAmount = perPersonAmount;
      if (Array.isArray(body.members)) {
        updates.members = body.members;
        updates.memberCount = memberCount;
      }

      // Also update individual payment amounts
      const paymentsSnap = await sessionRef.collection(COLLECTIONS.TURF_PAYMENTS).get();
      const batch = adminDb.batch();
      batch.update(sessionRef, updates);
      paymentsSnap.docs.forEach((doc) => {
        batch.update(doc.ref, {
          amount: perPersonAmount,
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
      await batch.commit();
      return NextResponse.json({ success: true });
    }

    await sessionRef.update(updates);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update session.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// ── DELETE /api/turf/sessions/[sessionId] ────────────────────────────────────

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  try {
    verifyAdminPin(request);
    const { sessionId } = await params;
    const sessionRef = adminDb.collection(COLLECTIONS.TURF_SESSIONS).doc(sessionId);

    const paymentsSnap = await sessionRef.collection(COLLECTIONS.TURF_PAYMENTS).get();
    const batch = adminDb.batch();
    paymentsSnap.docs.forEach((doc) => batch.delete(doc.ref));
    batch.delete(sessionRef);
    await batch.commit();

    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete session.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
