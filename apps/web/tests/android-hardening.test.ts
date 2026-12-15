import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRIVATE_DNS_HOST,
  deriveAndroidHardeningSpec,
} from "../lib/domain/android-hardening";

describe("Android Device Owner Hardening Spec (ADR-0009)", () => {
  it("enforces full hermetic hardening including factory-reset lock when Guardian PIN is active", () => {
    const spec = deriveAndroidHardeningSpec({
      level: "kosher",
      lockMode: "guardian_pin",
      allowRemoteUninstall: false,
      hideAppStore: true,
    });
    expect(spec).toEqual({
      privateDnsHost: DEFAULT_PRIVATE_DNS_HOST,
      disallowConfigPrivateDns: true,
      disallowSafeBoot: true,
      disallowAddUser: true,
      disallowUnknownSources: true,
      disallowFactoryReset: true,
    });
  });

  it("keeps anti-bypass protections active on kosher/strict even when unlocked, without locking factory reset", () => {
    const spec = deriveAndroidHardeningSpec({
      level: "kosher",
      lockMode: "unlocked",
      allowRemoteUninstall: true,
      hideAppStore: true,
    });
    expect(spec.disallowConfigPrivateDns).toBe(true);
    expect(spec.disallowSafeBoot).toBe(true);
    expect(spec.disallowAddUser).toBe(true);
    expect(spec.disallowUnknownSources).toBe(true);
    expect(spec.disallowFactoryReset).toBe(false);
  });

  it("relaxes restrictions when basic unlocked profile with remote uninstall allowed", () => {
    const spec = deriveAndroidHardeningSpec({
      level: "basic",
      lockMode: "unlocked",
      allowRemoteUninstall: true,
      hideAppStore: false,
    });
    expect(spec.disallowConfigPrivateDns).toBe(false);
    expect(spec.disallowSafeBoot).toBe(false);
    expect(spec.disallowAddUser).toBe(false);
    expect(spec.disallowUnknownSources).toBe(false);
    expect(spec.disallowFactoryReset).toBe(false);
  });
});
