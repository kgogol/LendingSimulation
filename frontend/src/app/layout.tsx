import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/layout/Header";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "LendingSimulation — Adaptive Lending Market Simulator",
  description: "Simulate how deposits and withdrawals affect lending market utilization and interest rates.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className} suppressHydrationWarning>
        <div className="min-h-screen bg-background">
          <Header />
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
