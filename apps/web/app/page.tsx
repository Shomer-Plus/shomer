import { Navbar } from "@/components/navbar";
import { HeroSection } from "@/components/hero-section";
import { ScenariosShowcase } from "@/components/scenarios-showcase";
import { PlatformsStrip } from "@/components/platforms-strip";
import { LockWorkflowSection } from "@/components/lock-workflow-section";
import { OpenSourceBand } from "@/components/open-source-band";
import { Footer } from "@/components/footer";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <ScenariosShowcase />
        <PlatformsStrip />
        <LockWorkflowSection />
        <OpenSourceBand />
      </main>
      <Footer />
    </div>
  );
}
