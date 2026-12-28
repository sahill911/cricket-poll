"use client";

import { useState, useEffect } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { useConfig } from "@/hooks/useConfig";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  IndianRupee,
  CheckCircle2,
  Clock,
  QrCode,
  Loader2,
  Search,
  Users,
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
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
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

  // Latest session payments
  const [latestPayments, setLatestPayments] = useState<Payment[]>([]);
  const [latestPaymentsLoading, setLatestPaymentsLoading] = useState(false);
  const [filterName, setFilterName] = useState("");

  // Self-mark paid state
  const [markingId, setMarkingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadSessions() {
      try {
        const res = await fetch("/api/turf/sessions", { signal });
        const data = await res.json();
        if (signal.aborted || !data.success) return;
        const rows: Session[] = data.data ?? [];
        setSessions(rows);
        if (rows.length) void loadPayments(rows[0].id);
      } catch {
        if (!signal.aborted) toast.error("Could not load sessions.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    async function loadPayments(sessionId: string) {
      setLatestPaymentsLoading(true);
      try {
        const res = await fetch(`/api/turf/sessions/${sessionId}`, { signal });
        const data = await res.json();
        if (!signal.aborted && data.success) setLatestPayments(data.data?.payments ?? []);
      } catch {
        if (!signal.aborted) toast.error("Could not load payments.");
      } finally {
        if (!signal.aborted) setLatestPaymentsLoading(false);
      }
    }

    async function loadQr() {
      try {
        const res = await fetch("/api/turf/qr", { signal });
        const data = await res.json();
        if (!signal.aborted && data.success) {
          setUpiQr(data.data.upiQrBase64 ?? null);
          setUpiId(data.data.upiId ?? null);
        }
      } catch {
        // The optional QR panel stays hidden if unavailable.
      }
    }

    void loadSessions();
    void loadQr();
    return () => controller.abort();
  }, []);

  async function markAsPaid(payment: Payment) {
    let registeredPlayerName = "";
    try {
      const raw = localStorage.getItem("cricket_registration");
      if (raw) {
        const parsed = JSON.parse(raw);
        registeredPlayerName = parsed.playerName || "";
      }
    } catch {
      // ignore
    }

    if (!registeredPlayerName || registeredPlayerName.toLowerCase() !== payment.memberName.toLowerCase()) {
      alert("either you have not registered or please mark in front of your name only");
      return;
    }

    setMarkingId(payment.id);
    try {
      const res = await fetch("/api/turf/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: payment.sessionId,
          paymentId: payment.id,
          memberName: registeredPlayerName,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error ?? "Failed to update.");
      } else {
        toast.success(`Marked ${registeredPlayerName} as paid! Admin will verify shortly 🎉`);
        
        // Update state in table
        setLatestPayments((prev) =>
          prev.map((p) =>
            p.id === payment.id
              ? {
                  ...p,
                  memberName: registeredPlayerName,
                  status: "paid",
                  paidDate: new Date().toISOString().split("T")[0]
                }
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

  const filteredPayments = latestPayments.filter((p) =>
    p.memberName.toLowerCase().includes(filterName.toLowerCase())
  );

  const { config, loading: configLoading } = useConfig();

  if (configLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 flex items-center justify-center">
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
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 flex items-center justify-center">
          <div className="glass rounded-2xl p-8 text-center max-w-sm w-full">
            <div className="w-14 h-14 rounded-full bg-amber-500/10 flex items-center justify-center mx-auto mb-4">
              <Clock className="w-7 h-7 text-amber-500" />
            </div>
            <h1 className="text-xl font-bold text-foreground mb-2">Payments Unavailable</h1>
            <p className="text-sm text-muted-foreground">
              The turf payment feature is currently disabled by the administrator. Please check back later.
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
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 sm:px-6 py-10 space-y-8">

        {/* Hero */}
        <section className="text-center space-y-2">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight gradient-text">
            Turf Payments
          </h1>
          <p className="text-muted-foreground text-sm">
            Friday Night Cricket · Split payments and tracking
          </p>
        </section>

        {/* Latest session + QR details */}
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-32 rounded-2xl shimmer" />
          </div>
        ) : latestSession ? (
          <div className="space-y-6">
            {/* Session Info Grid */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-secondary/20 border border-border/40 rounded-2xl p-5 text-center">
                <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                  Total Turf Amount
                </p>
                <p className="text-3xl font-black text-foreground mt-1.5 flex items-center justify-center gap-0.5">
                  <IndianRupee className="w-6 h-6 text-muted-foreground" />
                  {latestSession.totalAmount.toLocaleString()}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {latestSession.memberCount} players split
                </p>
              </div>
              <div className="bg-green-500/5 border border-green-500/30 rounded-2xl p-5 text-center">
                <p className="text-xs text-green-400/90 uppercase tracking-wider font-bold">
                  Your Contribution
                </p>
                <p className="text-3xl font-black text-green-400 mt-1.5 flex items-center justify-center gap-0.5">
                  <IndianRupee className="w-6 h-6 text-green-400/70" />
                  {latestSession.perPersonAmount.toFixed(2)}
                </p>
                <p className="text-[10px] text-green-400/60 mt-1">
                  {formatDate(latestSession.turfDate)}
                </p>
              </div>
            </div>

            {/* QR Code and Instructions */}
            {(upiQr || upiId) && (
              <section className="glass rounded-2xl p-6 flex flex-col items-center justify-center space-y-4 border border-green-500/20">
                <div className="flex items-center gap-2 text-green-400 font-bold text-sm uppercase tracking-wider">
                  <QrCode className="w-4 h-4 animate-pulse" />
                  Scan to Pay UPI
                </div>

                {upiQr && (
                  <div className="rounded-2xl overflow-hidden border border-border/60 p-2.5 bg-white shadow-lg shadow-black/25">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={upiQr}
                      alt="UPI QR Code"
                      className="w-48 h-48 object-contain"
                    />
                  </div>
                )}

                {upiId && (
                  <p className="text-xs font-semibold text-muted-foreground">
                    UPI ID:{" "}
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(upiId);
                        toast.success("UPI ID copied!");
                      }}
                      className="text-green-400 hover:text-green-300 underline underline-offset-2 font-bold"
                    >
                      {upiId}
                    </button>
                  </p>
                )}

                <div className="text-center space-y-1">
                  <p className="text-xs text-foreground font-semibold">
                    Once you pay via UPI, click <span className="text-green-400 font-bold">&quot;Payment done&quot;</span> next to your name below.
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    It will update your status to Paid instantly for everyone to see.
                  </p>
                </div>
              </section>
            )}

            {/* Player Status Table */}
            <section className="glass rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-green-500/10 border border-green-500/20 flex items-center justify-center">
                    <Users className="w-4.5 h-4.5 text-green-400" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">Players List</h2>
                    <p className="text-[10px] text-muted-foreground">Track who paid</p>
                  </div>
                </div>

                {/* Local Filter */}
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    value={filterName}
                    onChange={(e) => setFilterName(e.target.value)}
                    placeholder="Search name..."
                    className="pl-8 pr-3 py-1.5 w-36 sm:w-44 rounded-lg bg-secondary/50 border border-border/60 text-foreground text-xs placeholder:text-muted-foreground focus:outline-none focus:border-green-500/50"
                  />
                </div>
              </div>

              {latestPaymentsLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-11 rounded-lg shimmer" />
                  ))}
                </div>
              ) : (
                <div className="border border-border/40 rounded-xl overflow-hidden bg-secondary/5">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-secondary/40 border-b border-border/40 text-muted-foreground font-semibold uppercase tracking-wider">
                        <th className="p-3">Player</th>
                        <th className="p-3 text-right">Amount</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/30">
                      {filteredPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-secondary/20 transition-colors">
                          <td className="p-3 font-semibold text-foreground">{p.memberName}</td>
                          <td className="p-3 text-right text-muted-foreground">₹{p.amount.toFixed(2)}</td>
                          <td className="p-3 text-center">
                            <StatusBadge status={p.status} />
                          </td>
                          <td className="p-3 text-right">
                            {p.status === "pending" && (
                              <Button
                                size="sm"
                                onClick={() => markAsPaid(p)}
                                disabled={markingId === p.id}
                                className="h-7 text-[10px] px-2.5 bg-green-600 hover:bg-green-500 text-white font-bold gap-1 transition-all rounded-lg"
                              >
                                {markingId === p.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  "Payment done"
                                )}
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredPayments.length === 0 && (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-muted-foreground">
                            No players found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="glass rounded-2xl p-8 text-center text-muted-foreground text-sm">
            No turf sessions yet. Check back after Friday!
          </div>
        )}

        {/* All sessions summary */}
        {sessions.length > 1 && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
              Previous Weeks Sessions
            </h2>
            <div className="space-y-2">
              {sessions.slice(1).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between glass rounded-xl px-4 py-3 border border-border/30"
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
