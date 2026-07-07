export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { verifyAdminPin } from "@/lib/auth-helpers";
import { FieldValue } from "firebase-admin/firestore";

const TURF_CONFIG_REF = "config/turf";

// ── GET /api/turf/qr — fetch UPI QR config (public) ─────────────────────────

export async function GET() {
  try {
    const doc = await adminDb.doc(TURF_CONFIG_REF).get();
    if (!doc.exists) {
      return NextResponse.json({
        success: true,
        data: { upiQrBase64: null, upiId: null },
      });
    }
    const { upiQrBase64 = null, upiId = null } = doc.data() ?? {};
    return NextResponse.json({ success: true, data: { upiQrBase64, upiId } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch QR.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// ── POST /api/turf/qr — save UPI QR (admin only) ────────────────────────────

export async function POST(request: NextRequest) {
  try {
    verifyAdminPin(request);

    const { upiQrBase64, upiId } = await request.json();

    // Max ~500KB for QR image (base64 inflates ~33%)
    if (upiQrBase64 && upiQrBase64.length > 700_000) {
      return NextResponse.json(
        { success: false, error: "QR image is too large. Please use a smaller image (< 500 KB)." },
        { status: 400 }
      );
    }

    await adminDb.doc(TURF_CONFIG_REF).set(
      {
        upiQrBase64: upiQrBase64 ?? null,
        upiId: upiId ?? null,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save QR.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
