import { Navbar } from "@/components/navbar";
import { HeroSection } from "@/components/hero-section";
import { EditorialShowcase } from "@/components/editorial-showcase";
import { ScenariosShowcase } from "@/components/scenarios-showcase";
import { ComparisonSection } from "@/components/comparison-section";
import { PlatformsStrip } from "@/components/platforms-strip";
import { LockWorkflowSection } from "@/components/lock-workflow-section";
import { PricingTransparency } from "@/components/pricing-transparency";
import { OpenSourceBand } from "@/components/open-source-band";
import { Footer } from "@/components/footer";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <EditorialShowcase />
        <ScenariosShowcase />
        <ComparisonSection />
        <PlatformsStrip />
        <LockWorkflowSection />
        <PricingTransparency />
        <OpenSourceBand />
      </main>
      <Footer />
    </div>
  );
}
