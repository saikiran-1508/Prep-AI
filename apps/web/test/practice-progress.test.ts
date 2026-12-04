import { describe, expect, it } from "vitest";
import {
  answerEvidence,
  compareSessions,
  comparisonKey,
  isAssessed,
  portfolioSamples,
  scoredGroups,
  sessionIdFromLink,
} from "../lib/practice-progress";

describe("practice portfolio comparisons", () => {
  it("uses assessed sessions with matching settings, in time order", () => {
    const sessions = portfolioSamples();
    const groups = scoredGroups([...sessions].reverse());
    expect(groups).toHaveLength(1);
    expect(groups[0]?.map((s) => s.id)).toEqual(sessions.map((s) => s.id));
    expect(compareSessions(sessions[0]!, sessions[3]!)?.delta).toBe(1.7);
  });
  it("excludes demo, ungraded, active and unavailable assessments", () => {
    const session = portfolioSamples()[0]!;
    expect(isAssessed({ ...session, engine: "demo" })).toBe(false);
    expect(isAssessed({ ...session, status: "active" })).toBe(false);
    expect(isAssessed({ ...session, feedback: null })).toBe(false);
    expect(isAssessed({ ...session, feedback_status: "unavailable" })).toBe(
      false,
    );
    expect(
      isAssessed({ ...session, feedback: { ...session.feedback!, score: 0 } }),
    ).toBe(true);
  });
  it("rejects comparison across roles, modes, levels, durations or topics", () => {
    const [before, after] = portfolioSamples();
    for (const change of [
      { role: "Frontend engineer" },
      { mode: "technical" as const },
      { level: "senior" as const },
      { duration_min: 30 },
    ]) {
      expect(
        compareSessions(before!, {
          ...after!,
          config: { ...after!.config, ...change },
        }),
      ).toBeNull();
    }
    expect(
      compareSessions(before!, { ...after!, topics: ["Different"] }),
    ).toBeNull();
    expect(compareSessions(after!, before!)).toBeNull();
    expect(compareSessions(before!, before!)).toBeNull();
  });
  it("normalizes role casing, whitespace and topic ordering", () => {
    const session = portfolioSamples()[0]!;
    expect(comparisonKey(session)).toBe(
      comparisonKey({
        ...session,
        config: { ...session.config, role: " BACKEND   Engineer " },
        topics: ["Reliability", "Caching"],
      }),
    );
  });
  it("shows negative and unchanged results honestly", () => {
    const [before, after] = portfolioSamples();
    expect(
      compareSessions(before!, {
        ...after!,
        feedback: { ...after!.feedback!, score: 1.5 },
      })?.delta,
    ).toBe(-0.6);
    expect(
      compareSessions(before!, {
        ...after!,
        feedback: { ...after!.feedback!, score: 2.1 },
      })?.delta,
    ).toBe(0);
  });
  it("resolves only actual candidate answer evidence", () => {
    const session = portfolioSamples()[0]!;
    expect(answerEvidence(session, [1, 2, 999]).map((t) => t.id)).toEqual([2]);
  });
  it("sample results are deterministic and separate from actual session IDs", () => {
    expect(portfolioSamples()).toEqual(portfolioSamples());
    expect(portfolioSamples().every((s) => !s.id.startsWith("practice_"))).toBe(
      true,
    );
  });
});

describe("restoring previous interviews", () => {
  const id = `practice_${"a".repeat(32)}`;
  it("extracts IDs without using a supplied hostname", () => {
    expect(sessionIdFromLink(id)).toBe(id);
    expect(sessionIdFromLink(`https://example.com/practice/${id}`)).toBe(id);
    expect(
      sessionIdFromLink(`http://localhost:3000/practice/${id}?view=review`),
    ).toBe(id);
  });
  it("rejects unsafe or unsupported paths", () => {
    for (const input of [
      "javascript:alert(1)",
      "../../other",
      "practice_short",
      `https://example.com/api/practice/${id}`,
      `file:///practice/${id}`,
    ])
      expect(sessionIdFromLink(input)).toBeNull();
  });
});
