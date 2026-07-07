import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { ConfigProvider } from "@/context/ConfigContext";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Cricket Poll — Friday Night Registration",
  description: "Register for Friday night cricket. First come, first served — 16 spots only.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} font-sans antialiased`}>
        <ConfigProvider>
          {children}
          <Toaster position="top-center" richColors />
        </ConfigProvider>
      </body>
    </html>
  );
}
