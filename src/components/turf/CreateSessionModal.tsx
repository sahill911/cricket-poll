"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { TurfMember } from "@/types";
import { toast } from "sonner";
import { X, Plus, Loader2, Users, IndianRupee, Calendar, UserPlus } from "lucide-react";
import { randomUUID } from "crypto";

interface CreateSessionModalProps {
  adminPin: string;
  onClose: () => void;
  onCreated: () => void;
}

// Generate client-side UUID (browser-compatible)
function genId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function CreateSessionModal({
  adminPin,
  onClose,
  onCreated,
}: CreateSessionModalProps) {
  const [step, setStep] = useState<"form" | "preview">("form");
  const [turfDate, setTurfDate] = useState(() => {
    const d = new Date();
    return d.toISOString().split("T")[0];
  });
  const [totalAmount, setTotalAmount] = useState("");
  const [members, setMembers] = useState<TurfMember[]>([]);
  const [newMemberName, setNewMemberName] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetchingMembers, setFetchingMembers] = useState(true);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load current event's confirmed players as default members
  useEffect(() => {
    async function loadMembers() {
      try {
        const res = await fetch("/api/register", { method: "GET" }).catch(() => null);
        // Fallback: fetch sessions to see if any members exist
        // Since we don't have a standalone members endpoint, we'll start empty
        // and let admin add from current confirmed registrations via a helper
        const eventsRes = await fetch("/api/turf/sessions").catch(() => null);
        // Just start with empty list - admin adds manually or we can pre-fill
      } catch {
        // ignore
      } finally {
        setFetchingMembers(false);
      }
    }
    loadMembers();
  }, []);

  // Fetch confirmed players from current event
  useEffect(() => {
    async function fetchConfirmed() {
      try {
        // We'll read the admin page's player list via a simple public GET
        // The existing /api/register is POST-only, so we use client Firestore patterns
        // Instead, admin can type names manually
        setFetchingMembers(false);
      } catch {
        setFetchingMembers(false);
      }
    }
    fetchConfirmed();
  }, []);

  const perPerson =
    members.length > 0 && parseFloat(totalAmount) > 0
      ? Math.round((parseFloat(totalAmount) / members.length) * 100) / 100
      : 0;

  const addMember = () => {
    const name = newMemberName.trim();
    if (!name) return;
    if (members.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
      toast.error(`${name} is already in the list.`);
      return;
    }
    setMembers((prev) => [...prev, { id: genId(), name }]);
    setNewMemberName("");
    inputRef.current?.focus();
  };

  const removeMember = (id: string) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
  };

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
    if (members.length === 0) {
      toast.error("Please add at least one member.");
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
        body: JSON.stringify({ turfDate, totalAmount: amt, members }),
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

      toast.success("Session created! Payment records generated ✓");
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
            <h2 className="text-lg font-black text-foreground">New Turf Session</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Create payment records for all members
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

          {/* Members */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Members
              </label>
              <span className="text-xs text-muted-foreground">
                {members.length} selected
              </span>
            </div>

            {/* Add member input */}
            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addMember()}
                placeholder="Type member name & press Enter"
                className="flex-1 px-3 py-2 rounded-lg bg-secondary/50 border border-border/60 text-foreground text-sm placeholder:text-muted-foreground focus:outline-none focus:border-green-500/50 focus:ring-1 focus:ring-green-500/30 transition-all"
              />
              <Button
                size="sm"
                onClick={addMember}
                disabled={!newMemberName.trim()}
                className="bg-green-600 hover:bg-green-500 text-white gap-1 shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add
              </Button>
            </div>

            {/* Member chips */}
            {members.length > 0 && (
              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
                {members.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary/60 border border-border/60 text-sm text-foreground"
                  >
                    {m.name}
                    <button
                      onClick={() => removeMember(m.id)}
                      className="w-4 h-4 flex items-center justify-center rounded-full hover:bg-red-500/20 text-muted-foreground hover:text-red-400 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {members.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-3 border border-dashed border-border/40 rounded-lg">
                No members added yet. Type a name above and press Enter.
              </p>
            )}
          </div>

          {/* Live preview card */}
          {members.length > 0 && parseFloat(totalAmount) > 0 && (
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
                    {members.length}
                  </p>
                  <p className="text-xs text-muted-foreground">Members</p>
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
              disabled={loading || !turfDate || !totalAmount || members.length === 0}
              className="flex-1 bg-green-600 hover:bg-green-500 text-white font-bold gap-2"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : null}
              {confirmDuplicate ? "Confirm & Save" : "Create Session"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
