import { describe, expect, it } from "vitest";
import {
  FULL_ORIGINAL_CANVAS_CONFIG,
  STATIC_CANVAS_CONFIG,
  selectCanvasQualityTier,
  shouldDegradeQualityTier,
} from "../lib/domain/canvas-performance";

describe("selectCanvasQualityTier — Binary Full vs Static (ADR-0031)", () => {
  it("disables heavy animation on prefers-reduced-motion", () => {
    const config = selectCanvasQualityTier({
      prefersReducedMotion: true,
      hardwareConcurrency: 16,
      deviceMemoryGb: 32,
      viewportWidth: 1440,
    });
    expect(config).toEqual(STATIC_CANVAS_CONFIG);
    expect(config.animate).toBe(false);
  });

  it("disables heavy animation on weak CPUs (<= 4 cores) or low RAM (<= 4GB)", () => {
    expect(
      selectCanvasQualityTier({
        prefersReducedMotion: false,
        hardwareConcurrency: 4,
        deviceMemoryGb: 8,
        viewportWidth: 1366,
      }).animate
    ).toBe(false);

    expect(
      selectCanvasQualityTier({
        prefersReducedMotion: false,
        hardwareConcurrency: 8,
        deviceMemoryGb: 4,
        viewportWidth: 1440,
      }).animate
    ).toBe(false);
  });

  it("enables the FULL original 36-strand, 18-ring, 18-photon animation on capable hardware", () => {
    const config = selectCanvasQualityTier({
      prefersReducedMotion: false,
      hardwareConcurrency: 8,
      deviceMemoryGb: 16,
      viewportWidth: 1440,
    });
    expect(config).toEqual(FULL_ORIGINAL_CANVAS_CONFIG);
    expect(config.backStrands + config.frontStrands).toBe(36);
    expect(config.wingLines).toBe(18);
    expect(config.incomingPhotons).toBe(18);
  });
});

describe("shouldDegradeQualityTier", () => {
  it("cleanly stops animation (high -> static) if sustained frame cost exceeds 32ms", () => {
    expect(shouldDegradeQualityTier(38, "high")).toBe("static");
    expect(shouldDegradeQualityTier(14, "high")).toBe("high");
  });
});
