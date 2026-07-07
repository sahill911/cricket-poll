import { doc, onSnapshot, DocumentSnapshot, FirestoreError } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { AppConfig } from "@/types";
import { CONFIG_DOC_ID, COLLECTIONS } from "@/constants";

/**
 * Subscribes to the global app config document in Firestore.
 * This is used to drive real-time feature flags like `paymentEnabled`.
 * 
 * @param onUpdate - Callback fired with the new config when it changes
 * @param onError - Callback fired if the subscription fails
 * @returns An unsubscribe function to clean up the listener
 */
export const subscribeToConfig = (
  onUpdate: (config: AppConfig | null) => void,
  onError: (error: FirestoreError) => void
): (() => void) => {
  // Use the correct collection prefix if in dev mode, which is handled by COLLECTIONS.CONFIG
  const configDocRef = doc(db, COLLECTIONS.CONFIG, CONFIG_DOC_ID);

  const unsubscribe = onSnapshot(
    configDocRef,
    (snapshot: DocumentSnapshot) => {
      if (snapshot.exists()) {
        onUpdate(snapshot.data() as AppConfig);
      } else {
        onUpdate(null);
      }
    },
    (error) => {
      console.error("Config subscription error:", error);
      onError(error);
    }
  );

  return unsubscribe;
};
