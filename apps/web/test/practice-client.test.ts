import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PracticeSession } from "@deepinterview/shared";
import {
  PracticeError,
  practiceRequest,
  readHistory,
  rememberSession,
} from "../lib/practice-client";

function session(index = 1): PracticeSession {
  return {
    id: `practice_${index.toString(16).padStart(32, "0")}`,
    config: {
      mode: "project",
      role: "Engineer",
      level: "mid",
      topics: [],
      duration_min: 15,
      resume: "private résumé",
      job_description: "private job details",
    },
    status: "active",
    engine: "demo",
    turns: [
      {
        id: 1,
        role: "candidate",
        text: "private answer",
        topic_index: 0,
        kind: "answer",
        created_at: "2026-11-16T10:00:00Z",
      },
    ],
    topics: ["Projects"],
    topic_index: 0,
    probe_depth: 0,
    revision: 0,
    started_at: `2026-11-16T10:${String(index % 60).padStart(2, "0")}:00Z`,
    feedback: null,
    feedback_status: "pending",
  };
}

let data: Map<string, string>;
beforeEach(() => {
  data = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("practice history", () => {
  it("stores only the session index and excludes private content", () => {
    expect(rememberSession(session())).toBe(true);
    expect(readHistory()).toHaveLength(1);
    const stored = [...data.values()].join("");
    expect(stored).not.toContain("private");
    expect(stored).not.toContain("resume");
    expect(stored).not.toContain("turns");
  });
  it("updates a session in place and bounds history to 30 entries", () => {
    for (let i = 1; i <= 35; i++) rememberSession(session(i));
    expect(readHistory()).toHaveLength(30);
    const updated = { ...session(35), status: "complete" as const };
    rememberSession(updated);
    expect(readHistory().filter((s) => s.id === updated.id)).toHaveLength(1);
    expect(readHistory()[0]?.status).toBe("complete");
  });
  it("ignores corrupt, invalid, and unsafe history entries", () => {
    data.set("deepinterview.practice.v1", "invalid json");
    expect(readHistory()).toEqual([]);
    data.set(
      "deepinterview.practice.v1",
      JSON.stringify([{ id: "../../other-path" }]),
    );
    expect(readHistory()).toEqual([]);
  });
  it("keeps the interview usable when browser storage is unavailable", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
    });
    expect(readHistory()).toEqual([]);
    expect(rememberSession(session())).toBe(false);
  });
});

describe("practice API client", () => {
  it("reports upstream errors without converting them to demo answers", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Model unavailable" }), {
          status: 503,
        }),
      ),
    );
    await expect(practiceRequest(`/${session().id}`)).rejects.toMatchObject({
      message: "Model unavailable",
      status: 503,
    });
  });
  it("validates responses and carries request IDs for safe retry", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(session())));
    vi.stubGlobal("fetch", fetch);
    const body = {
      action: "answer",
      text: "An answer",
      expected_revision: 0,
      request_id: "safe_retry_id",
    };
    expect(await practiceRequest(`/${session().id}/reply`, body)).toEqual(
      session(),
    );
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body).request_id).toBe(
      "safe_retry_id",
    );
    expect(PracticeError.prototype).toBeInstanceOf(Error);
  });
});
