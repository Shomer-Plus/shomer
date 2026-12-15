import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { SupportClient } from "@/components/support-client";

export const metadata: Metadata = {
  title: "תמיכה בפרויקט | שומר+ (Shomer+)",
  description:
    "שומר+ הוא 100% חינם וקוד פתוח לזיכוי הרבים. ניתן לתמוך מרצון במימון שרתים, תעודות חתימה רשמיות ופיתוח שוטף.",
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
