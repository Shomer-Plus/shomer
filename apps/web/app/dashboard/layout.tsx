import React from "react";
import { Navbar } from "@/components/navbar";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <DashboardClient />
        {children}
      </main>
    </div>
  );
}
