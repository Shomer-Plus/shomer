import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { ResellerPortalClient } from "@/components/reseller/reseller-portal-client";
import { buildAlternates } from "@/lib/domain/seo";

export const metadata: Metadata = {
  title: "פורטל מפיצים וארגונים",
  description:
    "ניהול מרוכז של מכשירים, משפחות, מוסדות ובתי ספר עם שומר+ — 100% קוד פתוח וללא עמלות.",
  alternates: buildAlternates("/reseller"),
};

export default function ResellerPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <ResellerPortalClient />
      </main>
    </div>
  );
}
