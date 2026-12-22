import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { BlockedClient } from "@/components/blocked-client";

export const metadata: Metadata = {
  title: "אתר חסום",
  description: "הגישה לאתר זה נחסמה על ידי מערכת ההגנה של שומר+.",
  robots: { index: false, follow: false },
};

export default function BlockedPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={null}>
          <BlockedClient />
        </Suspense>
      </main>
    </div>
  );
}
