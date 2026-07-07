"use client";

import React, { createContext, useState, useEffect, ReactNode } from "react";
import { AppConfig } from "@/types";
import { subscribeToConfig } from "@/services/configService";
import { FirestoreError } from "firebase/firestore";

interface ConfigContextProps {
  config: AppConfig | null;
  loading: boolean;
  error: FirestoreError | null;
}

export const ConfigContext = createContext<ConfigContextProps>({
  config: null,
  loading: true,
  error: null,
});

export const ConfigProvider = ({ children }: { children: ReactNode }) => {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FirestoreError | null>(null);

  useEffect(() => {
    // Only subscribe once when the provider mounts
    const unsubscribe = subscribeToConfig(
      (newConfig) => {
        setConfig(newConfig);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    // Cleanup the listener when the provider unmounts
    return () => unsubscribe();
  }, []);

  return (
    <ConfigContext.Provider value={{ config, loading, error }}>
      {children}
    </ConfigContext.Provider>
  );
};
