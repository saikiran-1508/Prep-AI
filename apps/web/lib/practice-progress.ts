import type { PracticeSession, PracticeTurn } from "@deepinterview/shared";

const normalize = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, " ");

/** Configuration must match before we present a score change as comparable. */
export function comparisonKey(session: PracticeSession): string {
  const { role, mode, level, duration_min } = session.config;
  return JSON.stringify([
    normalize(role),
    mode,
    level,
    duration_min,
    [...new Set(session.topics.map(normalize))].sort(),
  ]);
}

export function isAssessed(session: PracticeSession): boolean {
  return (
    session.status === "complete" &&
    session.engine === "model" &&
    session.feedback_status === "ready" &&
    session.feedback?.score != null
  );
}

export function scoredGroups(sessions: PracticeSession[]): PracticeSession[][] {
  const groups = new Map<string, PracticeSession[]>();
  for (const session of sessions.filter(isAssessed)) {
    const key = comparisonKey(session);
    groups.set(key, [...(groups.get(key) ?? []), session]);
  }
  return [...groups.values()]
    .map((group) =>
      group.sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at)),
    )
    .sort(
      (a, b) =>
        Date.parse(b.at(-1)!.started_at) - Date.parse(a.at(-1)!.started_at),
    );
}

export function compareSessions(
  before: PracticeSession,
  after: PracticeSession,
) {
  if (
    !isAssessed(before) ||
    !isAssessed(after) ||
    before.id === after.id ||
    comparisonKey(before) !== comparisonKey(after) ||
    Date.parse(before.started_at) >= Date.parse(after.started_at)
  )
    return null;
  const delta =
    Math.round((after.feedback!.score! - before.feedback!.score!) * 10) / 10;
  return { before, after, delta };
}

/** Report references must resolve to a real candidate answer. */
export function answerEvidence(
  session: PracticeSession,
  turnIds: number[],
): PracticeTurn[] {
  return session.turns.filter(
    (turn) =>
      turn.role === "candidate" &&
      turn.kind === "answer" &&
      turnIds.includes(turn.id),
  );
}

/** Accept an ID or our session page URL, never fetch a user-provided host. */
export function sessionIdFromLink(value: string): string | null {
  const input = value.trim();
  if (/^practice_[a-f0-9]{32}$/.test(input)) return input;
  try {
    const url = new URL(input);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return (
      /^\/practice\/(practice_[a-f0-9]{32})\/?$/.exec(url.pathname)?.[1] ?? null
    );
  } catch {
    return null;
  }
}

export function portfolioSamples(): PracticeSession[] {
  const dates = ["2026-11-03", "2026-11-10", "2026-11-17", "2026-11-24"];
  return dates.map((date, index) => {
    const later = index >= 2;
    return {
      id: `sample-${index + 1}`,
      config: {
        mode: "project",
        role: "Backend engineer",
        level: "mid",
        topics: ["Caching", "Reliability"],
        duration_min: 15,
        resume: "",
        job_description: "",
      },
      status: "complete",
      engine: "model",
      topics: ["Caching", "Reliability"],
      topic_index: 1,
      probe_depth: 2,
      revision: 1,
      started_at: `${date}T10:00:00Z`,
      feedback_status: "ready",
      turns: [
        {
          id: 1,
          role: "interviewer",
          text: "How did you keep cached data consistent when the underlying data changed?",
          topic_index: 0,
          kind: "question",
          created_at: `${date}T10:01:00Z`,
        },
        {
          id: 2,
          role: "candidate",
          text: later
            ? "I invalidated the cache after a successful database write and set a TTL as a backstop. I also considered the race where a stale read repopulates the cache, and would use versioned keys for that path."
            : "I used Redis to cache the product lookups. It made the API faster, but I did not plan how updates would invalidate the cached values.",
          topic_index: 0,
          kind: "answer",
          created_at: `${date}T10:02:00Z`,
        },
        {
          id: 3,
          role: "interviewer",
          text: "How would you verify the effect under load?",
          topic_index: 1,
          kind: "followup",
          created_at: `${date}T10:03:00Z`,
        },
        {
          id: 4,
          role: "candidate",
          text: later
            ? "I would replay the same workload with and without the cache, compare p95 latency and error rates, and track hit ratio and database load. I would also test cache downtime to check the fallback."
            : "I would check whether it feels faster. I haven't picked a repeatable workload or latency metric yet.",
          topic_index: 1,
          kind: "answer",
          created_at: `${date}T10:04:00Z`,
        },
      ],
      feedback: {
        summary: later
          ? "The sample candidate explains consistency risks and proposes a repeatable validation plan. Further practice should explore concurrent cache updates."
          : "The sample candidate identifies caching as a useful technique but needs to explain invalidation and how the improvement would be measured.",
        score: [2.1, 2.7, 3.3, 3.8][index]!,
        strengths: [
          {
            title: later
              ? "Concrete validation plan"
              : "Identifies a useful caching approach",
            detail: later
              ? "Names a consistent workload, latency percentiles, error rates, and failure testing."
              : "Connects Redis caching to repeated product lookups.",
            turn_ids: [later ? 4 : 2],
          },
        ],
        gaps: [
          {
            title: later
              ? "Explore concurrent updates"
              : "Explain cache invalidation",
            detail: later
              ? "Work through the ordering of a cache miss and a database write."
              : "Describe when cached values become stale and how updates reach the cache.",
            turn_ids: [2],
          },
        ],
        drills: [
          {
            title: "Work through a stale-read race",
            prompt:
              "A read misses the cache while another request updates the database. What could happen next?",
            guidance:
              "Describe the order of events, identify when stale data may be cached, and discuss a mitigation and its trade-offs.",
          },
        ],
      },
    };
  });
}
