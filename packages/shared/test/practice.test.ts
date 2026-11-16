import { describe, expect, it } from "vitest";
import { PracticeConfigSchema, PracticeReplySchema } from "../src/practice";

describe("practice input contracts", () => {
  it("accepts a role-only configuration without résumé or job description", () => {
    const config = PracticeConfigSchema.parse({
      mode: "technical",
      role: "Engineer",
      level: "junior",
    });
    expect(config.resume).toBe("");
    expect(config.job_description).toBe("");
    expect(config.duration_min).toBe(15);
  });
  it("rejects empty roles, unsupported modes, excessive topics, and invalid durations", () => {
    const base = { mode: "general", role: "Engineer", level: "mid" };
    for (const change of [
      { role: "  " },
      { mode: "unknown" },
      { topics: Array(9).fill("SQL") },
      { duration_min: 60 },
    ]) {
      expect(
        PracticeConfigSchema.safeParse({ ...base, ...change }).success,
      ).toBe(false);
    }
  });
  it("requires bounded request IDs and revisions", () => {
    const base = {
      action: "answer",
      text: "SQL uses indexes.",
      expected_revision: 0,
      request_id: "request_123",
    };
    expect(PracticeReplySchema.safeParse(base).success).toBe(true);
    expect(
      PracticeReplySchema.safeParse({ ...base, expected_revision: -1 }).success,
    ).toBe(false);
    expect(
      PracticeReplySchema.safeParse({ ...base, request_id: "../../path" })
        .success,
    ).toBe(false);
  });
});
