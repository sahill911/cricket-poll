"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { X, Loader2, Users, IndianRupee, Calendar } from "lucide-react";

interface CreateSessionModalProps {
  adminPin: string;
  onClose: () => void;
  onCreated: () => void;
}

export function CreateSessionModal({
  adminPin,
  onClose,
  onCreated,
}: CreateSessionModalProps) {
  const [turfDate, setTurfDate] = useState(() => {
    const d = new Date();
    return d.toISOString().split("T")[0];
  });
  const [totalAmount, setTotalAmount] = useState("");
  const [memberCount, setMemberCount] = useState("14");
  const [loading, setLoading] = useState(false);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);

  const count = parseInt(memberCount) || 0;
  const perPerson =
    count > 0 && parseFloat(totalAmount) > 0
      ? Math.round((parseFloat(totalAmount) / count) * 100) / 100
      : 0;

  const handleSubmit = async () => {
    // Validations
    if (!turfDate) {
      toast.error("Please select a turf date.");
      return;
    }
    const amt = parseFloat(totalAmount);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Total amount must be greater than zero.");
      return;
    }
    if (count <= 0) {
      toast.error("Please specify a valid number of players (at least 1).");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/turf/sessions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminPin}`,
          ...(confirmDuplicate ? { "X-Confirm-Duplicate": "true" } : {}),
        },
        body: JSON.stringify({ turfDate, totalAmount: amt, memberCount: count }),
      });
      const data = await res.json();

      if (!data.success) {
        if (data.error === "DUPLICATE_DATE") {
          setConfirmDuplicate(true);
          toast.error(
            "A session already exists for this date. Click Save again to confirm.",
            { duration: 5000 }
          );
          setLoading(false);
          return;
        }
        toast.error(data.error ?? "Failed to create session.");
        setLoading(false);
        return;
      }

      toast.success("Session created! Split payment slots generated ✓");
      onCreated();
      onClose();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="glass-strong rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border/40">
          <div>
            <h2 className="text-lg font-black text-foreground">Split Payment</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Enter details to split the turf cost
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-secondary/60 text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Date */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Turf Date
            </label>
            <input
              type="date"
              value={turfDate}
              onChange={(e) => {
                setTurfDate(e.target.value);
                setConfirmDuplicate(false);
              }}
              className="w-full px-3 py-2.5 rounded-lg bg-secondary/50 border border-border/60 text-foreground text-sm focus:outline-none focus:border-green-500/50 focus:ring-1 focus:ring-green-500/30 transition-all"
            />
          </div>

          {/* Total Amount */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <IndianRupee className="w-3.5 h-3.5" /> Total Turf Amount (₹)
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              placeholder="e.g. 1400"
              className="w-full px-3 py-2.5 rounded-lg bg-secondary/50 border border-border/60 text-foreground text-sm placeholder:text-muted-foreground focus:outline-none focus:border-green-500/50 focus:ring-1 focus:ring-green-500/30 transition-all"
            />
          </div>

          {/* Number of Players */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Number of Players
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={memberCount}
              onChange={(e) => setMemberCount(e.target.value)}
              placeholder="e.g. 14"
              className="w-full px-3 py-2.5 rounded-lg bg-secondary/50 border border-border/60 text-foreground text-sm placeholder:text-muted-foreground focus:outline-none focus:border-green-500/50 focus:ring-1 focus:ring-green-500/30 transition-all"
            />
          </div>

          {/* Live preview card */}
          {count > 0 && parseFloat(totalAmount) > 0 && (
            <div className="glass rounded-xl p-4 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Preview
              </p>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="text-lg font-black text-foreground">
                    ₹{parseFloat(totalAmount).toLocaleString()}
                  </p>
                  <p className="text-xs text-muted-foreground">Total</p>
                </div>
                <div>
                  <p className="text-lg font-black text-foreground">
                    {count}
                  </p>
                  <p className="text-xs text-muted-foreground">Players</p>
                </div>
                <div>
                  <p className="text-lg font-black text-green-400">
                    ₹{perPerson.toFixed(2)}
                  </p>
                  <p className="text-xs text-muted-foreground">Per Person</p>
                </div>
              </div>
            </div>
          )}

          {/* Duplicate warning */}
          {confirmDuplicate && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs">
              ⚠️ A session already exists for this date. Click Save again to create another one.
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-1">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={loading || !turfDate || !totalAmount || count <= 0}
              className="flex-1 bg-green-600 hover:bg-green-500 text-white font-bold gap-2"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : null}
              {confirmDuplicate ? "Confirm & Save" : "Split payment"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
