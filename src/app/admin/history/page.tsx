"use client";

import { useState, useEffect, useCallback } from "react";
import { useAdminPin } from "@/hooks/useStoredValue";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  History,
  Users,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  ShieldCheck,
  KeyRound,
  Copy,
} from "lucide-react";


interface EventSummary {
  id: string;
  weekLabel: string;
  status: string;
  confirmedCount: number;
  waitingCount: number;
  playerLimit: number;
  waitlistLimit: number;
  createdAt: number | null;
  registrationOpensAt: number | null;
}

interface Registration {
  id: string;
  playerName: string;
  status: string;
  position: number;
  registeredAt: number | null;
}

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
          <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center mx-auto">
            <KeyRound className="w-7 h-7 text-blue-400" />
          </div>
          <div>
            <h1 className="text-xl font-black">Player History</h1>
            <p className="text-sm text-muted-foreground mt-1">Enter admin PIN to continue</p>
          </div>
          <div className="relative">
            <input
              type={showPin ? "text" : "password"}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && verify()}
              placeholder="Enter PIN..."
              className="w-full px-4 py-3 pr-12 rounded-xl bg-secondary/50 border border-border/60 text-foreground text-center text-xl tracking-widest focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/30 transition-all"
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
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Enter History Panel
          </Button>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function EventCard({
  event,
  adminPin,
}: {
  event: EventSummary;
  adminPin: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const fetchRegistrations = useCallback(async () => {
    if (loaded) return;
    setLoadingRegs(true);
    try {
      const res = await fetch(`/api/admin/history?eventId=${event.id}`, {
        headers: { Authorization: `Bearer ${adminPin}` },
      });
      const data = await res.json();
      if (data.success) {
        setRegistrations(data.data ?? []);
        setLoaded(true);
      } else {
        toast.error(data.error ?? "Failed to load.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setLoadingRegs(false);
    }
  }, [event.id, adminPin, loaded]);

  const toggleExpand = () => {
    if (!expanded && !loaded) fetchRegistrations();
    setExpanded((v) => !v);
  };

  const handleCopyList = () => {
    const confirmed = registrations.filter((r) => r.status === "confirmed");
    if (confirmed.length === 0) {
      toast.error("No confirmed players to copy.");
      return;
    }
    const text = confirmed.map((r) => r.playerName).join(", ");
    navigator.clipboard.writeText(text);
    toast.success("Confirmed players copied!");
  };

  const formatDate = (ms: number | null) => {
    if (!ms) return "—";
    return new Date(ms).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const confirmed = registrations.filter((r) => r.status === "confirmed");
  const waiting = registrations.filter((r) => r.status === "waiting");

  return (
    <div className="glass rounded-xl overflow-hidden">
      <button
        onClick={toggleExpand}
        className="w-full flex items-center justify-between gap-3 p-4 text-left hover:bg-secondary/20 transition-colors"
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-bold text-foreground truncate">
              {event.weekLabel || "Unnamed Week"}
            </p>
            <span
              className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${
                event.status === "open"
                  ? "border-green-500/40 bg-green-500/10 text-green-400"
                  : event.status === "closed"
                  ? "border-red-500/30 bg-red-500/10 text-red-400"
                  : "border-border/50 bg-secondary/50 text-muted-foreground"
              }`}
            >
              {event.status}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Created {formatDate(event.createdAt)} ·{" "}
            <span className="text-green-400 font-medium">
              {event.confirmedCount} confirmed
            </span>
            {event.waitingCount > 0 && (
              <span className="text-amber-400"> · {event.waitingCount} waiting</span>
            )}
          </p>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-border/40 px-4 py-4 space-y-3">
          {loadingRegs ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-10 rounded-lg shimmer" />
              ))}
            </div>
          ) : registrations.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              No registrations for this event.
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  {confirmed.length} confirmed · {waiting.length} waiting
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleCopyList}
                  className="h-7 text-xs border-green-500/30 text-green-400 hover:bg-green-500/10 gap-1.5"
                >
                  <Copy className="w-3 h-3" />
                  Copy List
                </Button>
              </div>

              {/* Confirmed players */}
              {confirmed.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold pb-0.5">
                    Confirmed
                  </p>
                  {confirmed.map((r, i) => (
                    <div
                      key={r.id}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-secondary/20"
                    >
                      <span className="text-xs text-muted-foreground w-5 text-center">
                        {i + 1}
                      </span>
                      <div className="w-7 h-7 rounded-full bg-green-500/15 text-green-300 flex items-center justify-center text-xs font-bold shrink-0">
                        {r.playerName.slice(0, 2).toUpperCase()}
                      </div>
                      <p className="text-sm font-medium text-foreground flex-1 truncate">
                        {r.playerName}
                      </p>
                      <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0" />
                    </div>
                  ))}
                </div>
              )}

              {/* Waiting players */}
              {waiting.length > 0 && (
                <div className="space-y-1">
                  <div className="h-px bg-border/40 my-2" />
                  <p className="text-xs text-amber-400/70 uppercase tracking-wider font-semibold pb-0.5">
                    Waiting List
                  </p>
                  {waiting.map((r, i) => (
                    <div
                      key={r.id}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-secondary/20"
                    >
                      <span className="text-xs text-muted-foreground w-5 text-center">
                        {i + 1}
                      </span>
                      <div className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-300 flex items-center justify-center text-xs font-bold shrink-0">
                        {r.playerName.slice(0, 2).toUpperCase()}
                      </div>
                      <p className="text-sm font-medium text-foreground flex-1 truncate">
                        {r.playerName}
                      </p>
                      <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminHistoryPage() {
  const [adminPin, setAdminPin] = useAdminPin();
  if (!adminPin) return <PinGate onSuccess={setAdminPin} />;
  return <EventHistory adminPin={adminPin} />;
}

function EventHistory({ adminPin }: { adminPin: string }) {
  const [events, setEvents] = useState<EventSummary[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/admin/history", {
          headers: { Authorization: `Bearer ${adminPin}` },
          signal: controller.signal,
        });
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!data.success) toast.error(data.error ?? "Failed to load.");
        setEvents(data.success ? data.data ?? [] : []);
      } catch {
        if (controller.signal.aborted) return;
        toast.error("Network error.");
        setEvents([]);
      }
    }
    void load();
    return () => controller.abort();
  }, [adminPin]);

  const history = events ?? [];
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-10 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center">
            <History className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-foreground">Player History</h1>
            <p className="text-sm text-muted-foreground">
              All past Friday night sessions
            </p>
          </div>
        </div>

        {/* Stats */}
        {history.length > 0 && (
          <div className="grid grid-cols-3 gap-3">
            <div className="glass rounded-xl p-3 text-center">
              <p className="text-xl font-black text-foreground">{history.length}</p>
              <p className="text-xs text-muted-foreground">Total Weeks</p>
            </div>
            <div className="glass rounded-xl p-3 text-center">
              <p className="text-xl font-black text-green-400">
                {history.reduce((s, e) => s + e.confirmedCount, 0)}
              </p>
              <p className="text-xs text-muted-foreground">Total Confirmed</p>
            </div>
            <div className="glass rounded-xl p-3 text-center">
              <p className="text-xl font-black text-amber-400">
                {history.reduce((s, e) => s + e.waitingCount, 0)}
              </p>
              <p className="text-xs text-muted-foreground">Total Waiting</p>
            </div>
          </div>
        )}

        {/* Events list */}
        <div className="space-y-3">
          {events === null ? (
            <>
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-16 rounded-xl shimmer" />
              ))}
            </>
          ) : events.length === 0 ? (
            <div className="glass rounded-xl p-10 text-center text-muted-foreground">
              <Users className="w-8 h-8 mx-auto mb-3 opacity-30" />
              <p className="text-sm">No event history found.</p>
            </div>
          ) : (
            events.map((event) => (
              <EventCard key={event.id} event={event} adminPin={adminPin} />
            ))
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
