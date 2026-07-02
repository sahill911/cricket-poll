"use client";

import { useState, useEffect, useCallback } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  IndianRupee,
  Calendar,
  CheckCircle2,
  Clock,
  QrCode,
  Loader2,
  Search,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface Payment {
  id: string;
  sessionId: string;
  turfDate: string;
  memberName: string;
  amount: number;
  status: string;
  paidDate: string | null;
  selfReported: boolean;
}

interface Session {
  id: string;
  turfDate: string;
  totalAmount: number;
  perPersonAmount: number;
  memberCount: number;
  status: string;
  payments?: Payment[];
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

export default function TurfPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [upiQr, setUpiQr] = useState<string | null>(null);
  const [upiId, setUpiId] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(true);

  // Member name search
  const [memberName, setMemberName] = useState("");
  const [searchedName, setSearchedName] = useState("");
  const [myPayments, setMyPayments] = useState<Payment[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Self-mark paid
  const [markingId, setMarkingId] = useState<string | null>(null);

  // Expand most recent session QR
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    fetchSessions();
    fetchQr();
  }, []);

  async function fetchSessions() {
    setLoading(true);
    try {
      const res = await fetch("/api/turf/sessions");
      const data = await res.json();
      if (data.success) setSessions(data.data ?? []);
    } catch {
      toast.error("Could not load sessions.");
    } finally {
      setLoading(false);
    }
  }

  async function fetchQr() {
    setQrLoading(true);
    try {
      const res = await fetch("/api/turf/qr");
      const data = await res.json();
      if (data.success) {
        setUpiQr(data.data.upiQrBase64 ?? null);
        setUpiId(data.data.upiId ?? null);
      }
    } catch {
      // ignore
    } finally {
      setQrLoading(false);
    }
  }

  async function searchPayments() {
    const name = memberName.trim();
    if (!name) return;
    setSearchLoading(true);
    setSearchedName(name);
    setMyPayments([]);

    try {
      const found: Payment[] = [];
      for (const session of sessions) {
        const res = await fetch(`/api/turf/sessions/${session.id}`);
        const data = await res.json();
        if (data.success && data.data.payments) {
          const matches: Payment[] = data.data.payments
            .filter(
              (p: Payment) =>
                p.memberName.toLowerCase().includes(name.toLowerCase())
            )
            .map((p: Payment) => ({ ...p, sessionId: session.id }));
          found.push(...matches);
        }
      }
      setMyPayments(found);
      if (found.length === 0) {
        toast.error(`No payment records found for "${name}".`);
      }
    } catch {
      toast.error("Search failed. Please try again.");
    } finally {
      setSearchLoading(false);
    }
  }

  async function markAsPaid(payment: Payment) {
    setMarkingId(payment.id);
    try {
      const res = await fetch("/api/turf/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: payment.sessionId,
          paymentId: payment.id,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error ?? "Failed to update.");
      } else {
        toast.success("Marked as paid! Admin will verify shortly 🎉");
        setMyPayments((prev) =>
          prev.map((p) =>
            p.id === payment.id
              ? { ...p, status: "paid", paidDate: new Date().toISOString().split("T")[0] }
              : p
          )
        );
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setMarkingId(null);
    }
  }

  const latestSession = sessions[0] ?? null;

  const formatDate = (d: string) => {
    const dt = new Date(d + "T12:00:00");
    return dt.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", year: "numeric" });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 sm:px-6 py-10 space-y-8">

        {/* Hero */}
        <section className="text-center space-y-2">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight gradient-text">
            Turf Payments
          </h1>
          <p className="text-muted-foreground text-sm">
            Friday Night Cricket · Pay your share via UPI
          </p>
        </section>

        {/* Latest session + QR */}
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-32 rounded-2xl shimmer" />
          </div>
        ) : latestSession ? (
          <section className="glass rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                  Latest Session
                </p>
                <p className="text-lg font-black text-foreground">
                  {formatDate(latestSession.turfDate)}
                </p>
                <p className="text-sm text-muted-foreground mt-0.5">
                  ₹{latestSession.perPersonAmount.toFixed(2)} per person ·{" "}
                  {latestSession.memberCount} players
                </p>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  latestSession.status === "finalized"
                    ? "border-green-500/40 bg-green-500/10 text-green-400"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-400"
                }`}
              >
                {latestSession.status === "finalized" ? "Finalized" : "Open"}
              </span>
            </div>

            {/* Pay via UPI button */}
            {(upiQr || upiId) && (
              <div className="space-y-3">
                <Button
                  variant="outline"
                  onClick={() => setShowQr((v) => !v)}
                  className="w-full border-green-500/40 text-green-400 hover:bg-green-500/10 gap-2"
                >
                  <QrCode className="w-4 h-4" />
                  {showQr ? "Hide" : "Show"} UPI QR Code to Pay
                  {showQr ? (
                    <ChevronUp className="w-4 h-4 ml-auto" />
                  ) : (
                    <ChevronDown className="w-4 h-4 ml-auto" />
                  )}
                </Button>

                {showQr && (
                  <div className="flex flex-col items-center gap-3 py-2">
                    {upiQr && (
                      <div className="rounded-2xl overflow-hidden border border-border/60 p-2 bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={upiQr}
                          alt="UPI QR Code"
                          className="w-56 h-56 object-contain"
                        />
                      </div>
                    )}
                    {upiId && (
                      <p className="text-sm font-medium text-foreground">
                        UPI ID:{" "}
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(upiId);
                            toast.success("UPI ID copied!");
                          }}
                          className="text-green-400 hover:text-green-300 underline underline-offset-2"
                        >
                          {upiId}
                        </button>
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground text-center">
                      Pay ₹{latestSession.perPersonAmount.toFixed(2)} · Then search your name below to mark as paid
                    </p>
                  </div>
                )}
              </div>
            )}

            {!upiQr && !upiId && !qrLoading && (
              <p className="text-xs text-muted-foreground text-center py-2">
                Admin hasn&apos;t set up UPI payment info yet.
              </p>
            )}
          </section>
        ) : (
          <div className="glass rounded-2xl p-8 text-center text-muted-foreground text-sm">
            No turf sessions yet. Check back after Friday!
          </div>
        )}

        {/* Member search */}
        <section className="glass rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-black text-foreground">My Payments</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Search by your name to see your payment history
            </p>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && searchPayments()}
                placeholder="Enter your name..."
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-secondary/50 border border-border/60 text-foreground text-sm placeholder:text-muted-foreground focus:outline-none focus:border-green-500/50 focus:ring-1 focus:ring-green-500/30 transition-all"
              />
            </div>
            <Button
              onClick={searchPayments}
              disabled={searchLoading || !memberName.trim()}
              className="bg-green-600 hover:bg-green-500 text-white gap-2 shrink-0"
            >
              {searchLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Search
            </Button>
          </div>

          {/* Results */}
          {searchLoading && (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 rounded-lg shimmer" />
              ))}
            </div>
          )}

          {!searchLoading && myPayments.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Showing payments for &ldquo;{searchedName}&rdquo;
              </p>
              {myPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 p-3 rounded-xl border border-border/50 bg-secondary/20"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <Calendar className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <p className="text-sm font-semibold text-foreground truncate">
                        {formatDate(p.turfDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <IndianRupee className="w-3 h-3" />
                      <span>₹{p.amount.toFixed(2)}</span>
                      {p.paidDate && <span>· Paid {p.paidDate}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={p.status} />
                    {p.status === "pending" && (
                      <Button
                        size="sm"
                        onClick={() => markAsPaid(p)}
                        disabled={markingId === p.id}
                        className="h-7 text-xs px-3 bg-green-600 hover:bg-green-500 text-white gap-1"
                      >
                        {markingId === p.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          "I&apos;ve Paid"
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* All sessions summary */}
        {sessions.length > 1 && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
              All Sessions
            </h2>
            <div className="space-y-2">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between glass rounded-xl px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {formatDate(s.turfDate)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      ₹{s.totalAmount.toLocaleString()} total · {s.memberCount} members · ₹
                      {s.perPersonAmount.toFixed(2)}/person
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      s.status === "finalized" ? "text-green-400" : "text-amber-400"
                    }`}
                  >
                    {s.status === "finalized" ? "✓ Done" : "Open"}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
