"use client";

import { useState, useEffect, useCallback } from "react";
import { useAdminPin } from "@/hooks/useStoredValue";
import { Navbar } from "@/components/layout/Navbar";
import { useConfig } from "@/hooks/useConfig";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TurfPaymentTable } from "@/components/turf/TurfPaymentTable";
import { CreateSessionModal } from "@/components/turf/CreateSessionModal";
import { toast } from "sonner";
import {
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Loader2,
  QrCode,
  Lock,
  LockOpen,
  IndianRupee,
  Eye,
  EyeOff,
  ShieldCheck,
  KeyRound,
  Activity,
} from "lucide-react";


interface Session {
  id: string;
  turfDate: string;
  totalAmount: number;
  perPersonAmount: number;
  memberCount: number;
  status: string;
  createdAt: number | null;
}

interface SessionWithPayments extends Session {
  payments: import("@/types").TurfPayment[];
}

// ── PIN Gate (reuse admin pattern) ────────────────────────────────────────────

function PinGate({ onSuccess }: { onSuccess: (pin: string) => void }) {
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPin, setShowPin] = useState(false);

  const verify = async () => {
    if (!pin.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json();
      if (data.success) {
        onSuccess(pin);
      } else {
        toast.error("Incorrect PIN.");
        setPin("");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4">
        <div className="glass rounded-2xl p-8 w-full max-w-sm space-y-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
            <KeyRound className="w-7 h-7 text-amber-400" />
          </div>
          <div>
            <h1 className="text-xl font-black">Turf Payments Admin</h1>
            <p className="text-sm text-muted-foreground mt-1">Enter admin PIN to continue</p>
          </div>
          <div className="relative">
            <input
              type={showPin ? "text" : "password"}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && verify()}
              placeholder="Enter PIN..."
              className="w-full px-4 py-3 pr-12 rounded-xl bg-secondary/50 border border-border/60 text-foreground text-center text-xl tracking-widest focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/30 transition-all"
              disabled={loading}
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShowPin(!showPin)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            >
              {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <Button
            onClick={verify}
            disabled={loading || !pin.trim()}
            className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-3 rounded-xl gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Enter Turf Panel
          </Button>
        </div>
      </main>
      <Footer />
    </div>
  );
}

// ── Session Card ──────────────────────────────────────────────────────────────

function SessionCard({
  session,
  adminPin,
  onDeleted,
  onUpdated,
}: {
  session: Session;
  adminPin: string;
  onDeleted: () => void;
  onUpdated: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState<SessionWithPayments | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editAmount, setEditAmount] = useState(false);
  const [newAmount, setNewAmount] = useState(String(session.totalAmount));
  const [updatingAmount, setUpdatingAmount] = useState(false);

  const loadDetail = useCallback(async () => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/turf/sessions/${session.id}`);
      const data = await res.json();
      if (data.success) setDetail(data.data);
    } catch {
      toast.error("Failed to load payments.");
    } finally {
      setDetailLoading(false);
    }
  }, [session.id]);

  const toggleExpand = () => {
    if (!expanded && !detail) loadDetail();
    setExpanded((v) => !v);
  };

  const handleDelete = async () => {
    if (!confirm(`Delete session for ${session.turfDate}? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/turf/sessions/${session.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminPin}` },
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Session deleted.");
        onDeleted();
      } else {
        toast.error(data.error ?? "Delete failed.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleFinalize = async () => {
    const newStatus = session.status === "open" ? "finalized" : "open";
    try {
      const res = await fetch(`/api/turf/sessions/${session.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminPin}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(newStatus === "finalized" ? "Session finalized ✓" : "Session re-opened.");
        onUpdated();
      } else {
        toast.error(data.error ?? "Update failed.");
      }
    } catch {
      toast.error("Network error.");
    }
  };

  const handleUpdateAmount = async () => {
    const amt = parseFloat(newAmount);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Enter a valid amount.");
      return;
    }
    setUpdatingAmount(true);
    try {
      const res = await fetch(`/api/turf/sessions/${session.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminPin}`,
        },
        body: JSON.stringify({ totalAmount: amt }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Amount updated. Per-person recalculated ✓");
        setEditAmount(false);
        onUpdated();
        if (expanded) loadDetail();
      } else {
        toast.error(data.error ?? "Update failed.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setUpdatingAmount(false);
    }
  };

  const formatDate = (d: string) => {
    const dt = new Date(d + "T12:00:00");
    return dt.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const paidCount = detail?.payments.filter((p) => p.status === "paid").length ?? 0;

  return (
    <div className="glass rounded-xl overflow-hidden">
      {/* Header row */}
      <div className="flex items-center gap-3 p-4">
        <button
          onClick={toggleExpand}
          className="flex-1 flex items-start gap-3 text-left"
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-bold text-foreground">
                {formatDate(session.turfDate)}
              </p>
              <span
                className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${
                  session.status === "finalized"
                    ? "border-green-500/40 bg-green-500/10 text-green-400"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-400"
                }`}
              >
                {session.status === "finalized" ? "Finalized" : "Open"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              ₹{session.totalAmount.toLocaleString()} total · {session.memberCount} members ·{" "}
              <span className="text-green-400 font-semibold">
                ₹{session.perPersonAmount.toFixed(2)}/person
              </span>
              {detail && (
                <span className="text-muted-foreground ml-1">
                  · {paidCount}/{session.memberCount} paid
                </span>
              )}
            </p>
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
          )}
        </button>

        {/* Action buttons */}
        <div className="flex items-center gap-1 shrink-0">
          {session.status === "open" && (
            <button
              onClick={() => setEditAmount((v) => !v)}
              title="Edit amount"
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary/60 text-muted-foreground hover:text-foreground transition-colors"
            >
              <IndianRupee className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={handleToggleFinalize}
            title={session.status === "open" ? "Finalize" : "Re-open"}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary/60 text-muted-foreground hover:text-foreground transition-colors"
          >
            {session.status === "open" ? (
              <Lock className="w-3.5 h-3.5" />
            ) : (
              <LockOpen className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            onClick={handleDelete}
            disabled={deleting}
            title="Delete session"
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors"
          >
            {deleting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Inline edit amount */}
      {editAmount && session.status === "open" && (
        <div className="px-4 pb-4 flex gap-2">
          <input
            type="number"
            value={newAmount}
            onChange={(e) => setNewAmount(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleUpdateAmount()}
            className="flex-1 px-3 py-2 rounded-lg bg-secondary/50 border border-border/60 text-foreground text-sm focus:outline-none focus:border-green-500/50 focus:ring-1 focus:ring-green-500/30"
            placeholder="New total amount"
          />
          <Button
            size="sm"
            onClick={handleUpdateAmount}
            disabled={updatingAmount}
            className="bg-green-600 hover:bg-green-500 text-white text-xs"
          >
            {updatingAmount ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Update"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEditAmount(false)} className="text-xs">
            Cancel
          </Button>
        </div>
      )}

      {/* Expanded payment table */}
      {expanded && (
        <div className="border-t border-border/40 px-4 py-4">
          {detailLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 rounded-lg shimmer" />
              ))}
            </div>
          ) : detail ? (
            <TurfPaymentTable
              payments={detail.payments}
              sessionId={session.id}
              sessionStatus={session.status}
              adminPin={adminPin}
              onUpdate={loadDetail}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

// ── QR Upload Panel ───────────────────────────────────────────────────────────

function QrUploadPanel({ adminPin }: { adminPin: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const [upiId, setUpiId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewQr, setPreviewQr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/turf/qr")
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setQr(d.data.upiQrBase64);
          setUpiId(d.data.upiId ?? "");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = ev.target?.result as string;
      setPreviewQr(base64);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/turf/qr", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminPin}`,
        },
        body: JSON.stringify({
          upiQrBase64: previewQr ?? qr,
          upiId: upiId.trim() || null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("UPI QR saved ✓");
        if (previewQr) setQr(previewQr);
        setPreviewQr(null);
      } else {
        toast.error(data.error ?? "Save failed.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="glass rounded-xl p-5 space-y-4">
      <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
        <QrCode className="w-3.5 h-3.5" /> UPI / GPay QR Code
      </h3>

      {loading ? (
        <Skeleton className="h-20 rounded-lg shimmer" />
      ) : (
        <div className="flex flex-col sm:flex-row gap-4 items-start">
          {/* Current / preview QR */}
          <div className="shrink-0">
            {(previewQr ?? qr) ? (
              <div className="rounded-xl overflow-hidden border border-border/60 p-1.5 bg-white w-28 h-28">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewQr ?? qr!}
                  alt="UPI QR"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-28 h-28 rounded-xl border border-dashed border-border/50 flex items-center justify-center text-muted-foreground text-xs text-center">
                No QR set
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex-1 space-y-3 w-full">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                UPI ID (optional)
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@upi"
                className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border/60 text-foreground text-sm focus:outline-none focus:border-green-500/50 focus:ring-1 focus:ring-green-500/30 transition-all"
              />
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Upload QR Screenshot
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="w-full text-xs text-muted-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-secondary file:text-foreground file:text-xs file:cursor-pointer cursor-pointer"
              />
            </div>

            <Button
              onClick={handleSave}
              disabled={saving}
              size="sm"
              className="bg-green-600 hover:bg-green-500 text-white gap-2"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save QR & UPI ID
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Admin Turf Page ──────────────────────────────────────────────────────

export default function AdminTurfPage() {
  const [adminPin, setAdminPin] = useAdminPin();
  if (!adminPin) return <PinGate onSuccess={setAdminPin} />;
  return <TurfDashboard adminPin={adminPin} />;
}

function TurfDashboard({ adminPin }: { adminPin: string }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [revision, setRevision] = useState(0);

  function refreshSessions() {
    setLoading(true);
    setRevision((current) => current + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/turf/sessions", { signal: controller.signal });
        const data = await res.json();
        if (!controller.signal.aborted && data.success) setSessions(data.data ?? []);
      } catch {
        if (!controller.signal.aborted) toast.error("Failed to load sessions.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [revision]);

  const { config, loading: configLoading } = useConfig();

  if (configLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 max-w-4xl mx-auto w-full px-4 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-green-500" />
        </main>
        <Footer />
      </div>
    );
  }

  if (config && !config.paymentEnabled) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 max-w-4xl mx-auto w-full px-4 flex items-center justify-center">
          <div className="glass rounded-2xl p-8 text-center max-w-sm w-full">
            <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
              <EyeOff className="w-7 h-7 text-red-500" />
            </div>
            <h1 className="text-xl font-bold text-foreground mb-2">Feature Disabled</h1>
            <p className="text-sm text-muted-foreground">
              Turf Payments are currently disabled in the global configuration.
            </p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-10 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-500/10 border border-green-500/30 flex items-center justify-center">
              <IndianRupee className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-foreground">Turf Payments</h1>
              <p className="text-sm text-muted-foreground">Friday Night Cricket</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-green-400/70">
              <Activity className="w-3.5 h-3.5 animate-pulse" />
              <span className="hidden sm:inline">Live</span>
            </div>
            <Button
              onClick={() => setShowCreate(true)}
              className="bg-green-600 hover:bg-green-500 text-white font-bold gap-2"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Split payment</span>
              <span className="sm:hidden">Split</span>
            </Button>
          </div>
        </div>

        {/* QR Upload */}
        <QrUploadPanel adminPin={adminPin} />

        {/* Sessions list */}
        <div className="space-y-4">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Payment Sessions ({sessions.length})
          </h2>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20 rounded-xl shimmer" />
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <div className="glass rounded-xl p-8 text-center text-muted-foreground">
              <IndianRupee className="w-8 h-8 mx-auto mb-3 opacity-30" />
              <p className="text-sm">No sessions yet. Create the first one!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((s) => (
                <SessionCard
                  key={s.id}
                  session={s}
                  adminPin={adminPin}
                  onDeleted={refreshSessions}
                  onUpdated={refreshSessions}
                />
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />

      {/* Create modal */}
      {showCreate && (
        <CreateSessionModal
          adminPin={adminPin}
          onClose={() => setShowCreate(false)}
          onCreated={refreshSessions}
        />
      )}
    </div>
  );
}
