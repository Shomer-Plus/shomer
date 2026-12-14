import { Navbar } from "@/components/navbar";
import { ResellerPortalClient } from "@/components/reseller/reseller-portal-client";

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
