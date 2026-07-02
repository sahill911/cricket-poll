"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TurfPayment } from "@/types";
import { toast } from "sonner";
import { CheckCircle2, Clock, Loader2, StickyNote } from "lucide-react";

interface TurfPaymentTableProps {
  payments: TurfPayment[];
  sessionId: string;
  sessionStatus: string;
  adminPin: string;
  onUpdate: () => void;
}

function StatusBadge({ status }: { status: string }) {
  const isPaid = status === "paid";
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        isPaid
          ? "border-green-500/40 bg-green-500/10 text-green-400"
          : "border-amber-500/40 bg-amber-500/10 text-amber-400"
      }`}
    >
      {isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
      {isPaid ? "Paid" : "Pending"}
    </span>
  );
}

export function TurfPaymentTable({
  payments,
  sessionId,
  sessionStatus,
  adminPin,
  onUpdate,
}: TurfPaymentTableProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [notesId, setNotesId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");

  const paidCount = payments.filter((p) => p.status === "paid").length;
  const totalAmount = payments.reduce((s, p) => s + p.amount, 0);
  const paidAmount = payments
    .filter((p) => p.status === "paid")
    .reduce((s, p) => s + p.amount, 0);

  const updatePayment = async (
    paymentId: string,
    body: Record<string, unknown>
  ) => {
    setLoadingId(paymentId);
    try {
      const res = await fetch(
        `/api/turf/sessions/${sessionId}/payments/${paymentId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminPin}`,
          },
          body: JSON.stringify(body),
        }
      );
      const data = await res.json();
      if (!data.success) toast.error(data.error ?? "Update failed.");
      else {
        toast.success("Payment updated ✓");
        onUpdate();
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setLoadingId(null);
    }
  };

  const toggleStatus = (p: TurfPayment) => {
    const newStatus = p.status === "paid" ? "pending" : "paid";
    const today = new Date().toISOString().split("T")[0];
    updatePayment(p.id, {
      status: newStatus,
      paidDate: newStatus === "paid" ? today : null,
    });
  };

  const saveNote = async (paymentId: string) => {
    await updatePayment(paymentId, { notes: noteText });
    setNotesId(null);
    setNoteText("");
  };

  if (payments.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-6">
        No payment records found.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {/* Summary bar */}
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="text-green-400 font-medium">
          {paidCount}/{payments.length} paid
        </span>
        <span>·</span>
        <span>
          ₹{paidAmount.toFixed(0)} / ₹{totalAmount.toFixed(0)} collected
        </span>
        {paidCount === payments.length && (
          <span className="text-green-400 font-semibold">🎉 All settled!</span>
        )}
      </div>

      {/* Payment rows */}
      <div className="space-y-1">
        {payments.map((p, idx) => (
          <div
            key={p.id}
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-transparent hover:border-border/40 hover:bg-secondary/30 transition-all group"
          >
            {/* Rank */}
            <span className="text-xs text-muted-foreground w-5 text-center shrink-0">
              {idx + 1}
            </span>

            {/* Avatar */}
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                p.status === "paid"
                  ? "bg-green-500/15 text-green-300"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              {p.memberName.slice(0, 2).toUpperCase()}
            </div>

            {/* Name + meta */}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">
                {p.memberName}
              </p>
              <p className="text-xs text-muted-foreground">
                ₹{p.amount.toFixed(2)}
                {p.paidDate && ` · ${p.paidDate}`}
                {p.selfReported && (
                  <span className="text-blue-400 ml-1">(self-reported)</span>
                )}
              </p>
              {p.notes && (
                <p className="text-xs text-muted-foreground/70 italic mt-0.5 truncate">
                  {p.notes}
                </p>
              )}
            </div>

            {/* Status badge */}
            <StatusBadge status={p.status} />

            {/* Actions */}
            {sessionStatus === "open" && (
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                {/* Note icon */}
                <button
                  onClick={() => {
                    setNotesId(p.id);
                    setNoteText(p.notes ?? "");
                  }}
                  className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-secondary/60 text-muted-foreground hover:text-foreground transition-colors"
                  title="Add note"
                >
                  <StickyNote className="w-3.5 h-3.5" />
                </button>

                {/* Toggle status */}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={loadingId === p.id}
                  onClick={() => toggleStatus(p)}
                  className={`h-7 text-xs px-2.5 ${
                    p.status === "paid"
                      ? "border-amber-500/40 text-amber-400 hover:bg-amber-500/10"
                      : "border-green-500/40 text-green-400 hover:bg-green-500/10"
                  }`}
                >
                  {loadingId === p.id ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : p.status === "paid" ? (
                    "Undo"
                  ) : (
                    "Mark Paid"
                  )}
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Note editor */}
      {notesId && (
        <div className="glass rounded-xl p-4 space-y-2 border border-border/60">
          <label className="text-xs text-muted-foreground uppercase tracking-wider">
            Add Note
          </label>
          <input
            type="text"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveNote(notesId)}
            placeholder="e.g. Paid in cash, transferred to Sahil..."
            className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border/60 text-foreground text-sm placeholder:text-muted-foreground focus:outline-none focus:border-green-500/50 focus:ring-1 focus:ring-green-500/30"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => saveNote(notesId)}
              className="bg-green-600 hover:bg-green-500 text-white text-xs"
            >
              Save
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setNotesId(null)}
              className="text-xs"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
