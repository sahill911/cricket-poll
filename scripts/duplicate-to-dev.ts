import "dotenv/config";
import "dotenv/config";
import { initializeApp, cert, App } from "firebase-admin/app";
import { getFirestore, Firestore, QueryDocumentSnapshot } from "firebase-admin/firestore";
import * as fs from "fs";
import * as path from "path";

// ── Constants ─────────────────────────────────────────────────────────────────

const DEV_PREFIX = "dev_";
const BATCH_SIZE = 400; // stay comfortably below Firestore's 500 limit
const PAGE_SIZE = 200; // documents fetched per paginated read

// ── Initialise Firebase Admin ─────────────────────────────────────────────────

function initAdmin(): App {
  const keyEnv = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

  if (keyEnv) {
    let serviceAccount = JSON.parse(keyEnv);
    // handle double-encoded JSON (common when set via Vercel/CI)
    if (typeof serviceAccount === "string") {
      serviceAccount = JSON.parse(serviceAccount);
    }
    if (serviceAccount.private_key) {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");
    }
    console.log("🔑 Using FIREBASE_SERVICE_ACCOUNT_KEY from environment.");
    return initializeApp({ credential: cert(serviceAccount) });
  }

  const credFile = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (credFile) {
    const resolved = path.resolve(credFile);
    console.log(`🔑 Using service account file: ${resolved}`);
    const serviceAccount = JSON.parse(fs.readFileSync(resolved, "utf-8"));
    return initializeApp({ credential: cert(serviceAccount) });
  }

  throw new Error(
    "No Firebase credentials found.\n" +
    "Set FIREBASE_SERVICE_ACCOUNT_KEY (JSON string) or " +
    "GOOGLE_APPLICATION_CREDENTIALS (path to .json file)."
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function log(msg: string) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

/** Flush a batch and return a fresh one */
async function flushBatch(
  db: Firestore,
  batch: FirebaseFirestore.WriteBatch,
  count: number
): Promise<FirebaseFirestore.WriteBatch> {
  await batch.commit();
  log(`    ✔ Committed batch of ${count} document(s).`);
  return db.batch();
}

// ── Core: copy one collection ─────────────────────────────────────────────────

async function copyCollection(
  db: Firestore,
  srcId: string,
  destId: string
): Promise<number> {
  log(`\n📂 Copying  "${srcId}"  →  "${destId}"`);

  const srcRef = db.collection(srcId);
  const destRef = db.collection(destId);

  let batch = db.batch();
  let batchCount = 0;
  let totalCopied = 0;
  let lastDoc: QueryDocumentSnapshot | null = null;
  let page = 0;

  while (true) {
    // Build paginated query
    let query = srcRef.orderBy("__name__").limit(PAGE_SIZE);
    if (lastDoc) query = query.startAfter(lastDoc);

    const snap = await query.get();
    if (snap.empty) break;

    page++;
    log(`  → Page ${page}: fetched ${snap.docs.length} doc(s)`);

    for (const doc of snap.docs) {
      const destDocRef = destRef.doc(doc.id);
      batch.set(destDocRef, doc.data());
      batchCount++;
      totalCopied++;

      if (batchCount >= BATCH_SIZE) {
        batch = await flushBatch(db, batch, batchCount);
        batchCount = 0;
      }
    }

    lastDoc = snap.docs[snap.docs.length - 1];

    // If we got fewer docs than PAGE_SIZE we've reached the end
    if (snap.docs.length < PAGE_SIZE) break;
  }

  // Commit any remaining writes
  if (batchCount > 0) {
    batch = await flushBatch(db, batch, batchCount);
  }

  log(`  ✅ "${srcId}" done — ${totalCopied} document(s) copied to "${destId}".`);
  return totalCopied;
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log("════════════════════════════════════════════════════════");
  console.log("  Firestore → dev_ Collection Duplicator");
  console.log("════════════════════════════════════════════════════════");

  const app = initAdmin();
  const db = getFirestore(app);

  // Fetch all top-level collections
  const collections = await db.listCollections();
  const allIds = collections.map((c) => c.id);

  // Skip collections that are already dev_ prefixed
  const prodIds = allIds.filter((id) => !id.startsWith(DEV_PREFIX));

  if (prodIds.length === 0) {
    log("⚠️  No production collections found. Nothing to copy.");
    process.exit(0);
  }

  log(`Found ${prodIds.length} production collection(s): ${prodIds.join(", ")}`);
  log(`Target prefix: "${DEV_PREFIX}"`);

  const results: Record<string, number> = {};

  for (const srcId of prodIds) {
    const destId = `${DEV_PREFIX}${srcId}`;
    const count = await copyCollection(db, srcId, destId);
    results[srcId] = count;
  }

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log("\n════════════════════════════════════════════════════════");
  console.log("  SUMMARY");
  console.log("════════════════════════════════════════════════════════");

  let grandTotal = 0;
  for (const [src, count] of Object.entries(results)) {
    const dest = `${DEV_PREFIX}${src}`;
    console.log(`  ${src.padEnd(30)} → ${dest.padEnd(36)} (${count} docs)`);
    grandTotal += count;
  }

  console.log("────────────────────────────────────────────────────────");
  console.log(`  Total documents copied: ${grandTotal}`);
  console.log("════════════════════════════════════════════════════════");
  log("🎉 All done! Production collections were NOT modified.");
}

main().catch((err) => {
  console.error("\n❌ Fatal error:", err.message ?? err);
  process.exit(1);
});
