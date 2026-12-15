import { Navbar } from "@/components/navbar";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export default function DashboardAnalyticsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <DashboardClient activeSection="analytics" />
      </main>
    </div>
  );
}
