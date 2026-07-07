import { useContext } from "react";
import { ConfigContext } from "@/context/ConfigContext";

/**
 * Hook to access the real-time global AppConfig.
 * Ensure the component using this is wrapped inside a <ConfigProvider>.
 */
export const useConfig = () => {
  const context = useContext(ConfigContext);
  if (!context) {
    throw new Error("useConfig must be used within a ConfigProvider");
  }
  return context;
};
