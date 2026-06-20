import { describe, expect, it } from "vitest";
import { generateAgentToken, hashAgentToken, safeEqualHash } from "../src/lib/crypto";

describe("agent token hashing", () => {
  it("generates one-time-looking tokens and deterministic hashes without storing raw tokens", () => {
    const token = generateAgentToken();
    expect(token.startsWith("adk_")).toBe(true);
    const hash = hashAgentToken(token);
    expect(hash).not.toContain(token);
    expect(hashAgentToken(token)).toBe(hash);
    expect(hashAgentToken(`${token}x`)).not.toBe(hash);
    expect(safeEqualHash(hash, hashAgentToken(token))).toBe(true);
  });
});
