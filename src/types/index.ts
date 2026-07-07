import { Timestamp } from "firebase/firestore";

// ─── Event ────────────────────────────────────────────────────────────────────

export type EventStatus = "upcoming" | "open" | "closed";

export interface CricketEvent {
  id: string;
  weekLabel: string;
  status: EventStatus;
  registrationOpensAt: Timestamp;   // informational — admin sets this
  playerLimit: number;
  waitlistLimit: number;
  confirmedCount: number;
  waitingCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ─── Registration ─────────────────────────────────────────────────────────────

export type RegistrationStatus = "confirmed" | "waiting" | "cancelled";

export interface Registration {
  registrationId: string;   // doc ID — UUID, returned to client for cancellation
  playerName: string;       // display name entered by player
  status: RegistrationStatus;
  position: number;
  registeredAt: Timestamp;
  cancelledAt: Timestamp | null;
}

// ─── App Config ───────────────────────────────────────────────────────────────

export interface AppConfig {
  currentEventId: string;
  playerLimit: number;
  waitlistLimit: number;
  paymentEnabled?: boolean;
}

// ─── Local Player State (stored in localStorage) ──────────────────────────────

export interface LocalPlayerState {
  playerName: string;
  registrationId: string;
  eventId: string;
  status: "confirmed" | "waiting";
  position: number;
}

// ─── Turf Payments ───────────────────────────────────────────────────────────

export interface TurfMember {
  id: string;   // UUID unique per session
  name: string;
}

export type TurfPaymentStatus = "pending" | "paid";
export type TurfSessionStatus = "open" | "finalized";

export interface TurfSession {
  id: string;
  turfDate: string;           // "YYYY-MM-DD"
  totalAmount: number;
  perPersonAmount: number;
  memberCount: number;
  members: TurfMember[];
  status: TurfSessionStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TurfPayment {
  id: string;
  sessionId: string;
  turfDate: string;
  memberId: string;
  memberName: string;
  amount: number;
  status: TurfPaymentStatus;
  paidDate: string | null;      // "YYYY-MM-DD"
  paymentMethod: string | null;
  notes: string | null;
  selfReported: boolean;        // true if member marked themselves paid
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export interface ApiResponse<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}
