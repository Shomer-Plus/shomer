import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { SupportClient } from "@/components/support-client";
import { buildAlternates } from "@/lib/domain/seo";

export const metadata: Metadata = {
  title: "תמיכה בפרויקט",
  description:
    "שומר+ הוא 100% חינם וקוד פתוח לזיכוי הרבים. ניתן לתמוך מרצון במימון שרתים, תעודות חתימה רשמיות ופיתוח שוטף.",
  alternates: buildAlternates("/support"),
};

export default function SupportPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <SupportClient />
      </main>
      <Footer />
    </div>
  );
}
