import dynamic from "next/dynamic";
import { Navbar } from "@/components/navbar";
import { HeroSection } from "@/components/hero-section";
import { Footer } from "@/components/footer";

// Code-split below-the-fold sections so above-the-fold Hero paints and hydrates immediately
// while preserving the exact same visual layout and SSR HTML.
const EditorialShowcase = dynamic(() =>
  import("@/components/editorial-showcase").then((m) => m.EditorialShowcase)
);
const ScenariosShowcase = dynamic(() =>
  import("@/components/scenarios-showcase").then((m) => m.ScenariosShowcase)
);
const ComparisonSection = dynamic(() =>
  import("@/components/comparison-section").then((m) => m.ComparisonSection)
);
const PlatformsStrip = dynamic(() =>
  import("@/components/platforms-strip").then((m) => m.PlatformsStrip)
);
const LockWorkflowSection = dynamic(() =>
  import("@/components/lock-workflow-section").then((m) => m.LockWorkflowSection)
);
const PricingTransparency = dynamic(() =>
  import("@/components/pricing-transparency").then((m) => m.PricingTransparency)
);
const OpenSourceBand = dynamic(() =>
  import("@/components/open-source-band").then((m) => m.OpenSourceBand)
);

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <div style={{ contentVisibility: "auto", containIntrinsicSize: "1px 640px" }}>
          <EditorialShowcase />
        </div>
        <div style={{ contentVisibility: "auto", containIntrinsicSize: "1px 640px" }}>
          <ScenariosShowcase />
        </div>
        <div style={{ contentVisibility: "auto", containIntrinsicSize: "1px 640px" }}>
          <ComparisonSection />
        </div>
        <div style={{ contentVisibility: "auto", containIntrinsicSize: "1px 520px" }}>
          <PlatformsStrip />
        </div>
        <div style={{ contentVisibility: "auto", containIntrinsicSize: "1px 520px" }}>
          <LockWorkflowSection />
        </div>
        <div style={{ contentVisibility: "auto", containIntrinsicSize: "1px 480px" }}>
          <PricingTransparency />
        </div>
        <div style={{ contentVisibility: "auto", containIntrinsicSize: "1px 360px" }}>
          <OpenSourceBand />
        </div>
      </main>
      <Footer />
    </div>
  );
}
