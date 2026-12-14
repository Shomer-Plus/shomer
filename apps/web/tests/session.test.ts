import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/server/session";

describe("session seam", () => {
  const secret = "test-shomer-signing-secret-32chars!";

  it("issues and verifies a valid family session token", () => {
    const token = createSessionToken({ familyId: "fam_123", email: "parent@home.il" }, secret, 3600);
    const payload = verifySessionToken(token, secret);
    expect(payload).toEqual({ familyId: "fam_123", email: "parent@home.il" });
  });

  it("rejects tampered tokens", () => {
    const token = createSessionToken({ familyId: "fam_123", email: "parent@home.il" }, secret, 3600);
    const tampered = `${token.slice(0, -4)}AAAA`;
    expect(verifySessionToken(tampered, secret)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const token = createSessionToken({ familyId: "fam_123", email: "parent@home.il" }, secret, -10);
    expect(verifySessionToken(token, secret)).toBeNull();
  });

  it("preserves optional sessionId for revocable server-side sessions", () => {
    const token = createSessionToken(
      { familyId: "fam_123", email: "parent@home.il", sessionId: "sess_abc123" },
      secret,
      3600
    );
    const payload = verifySessionToken(token, secret);
    expect(payload).toEqual({
      familyId: "fam_123",
      email: "parent@home.il",
      sessionId: "sess_abc123",
    });
  });
});
