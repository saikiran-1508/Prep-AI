import { z } from "zod";
import {
  PracticeSessionSchema,
  type PracticeSession,
} from "@deepinterview/shared";

const KEY = "deepinterview.practice.v1";
const SummarySchema = z.object({
  id: z.string().regex(/^practice_[a-f0-9]{32}$/),
  role: z.string().max(100),
  mode: z.string(),
  status: z.enum(["active", "complete"]),
  started_at: z.string(),
  score: z.number().min(0).max(5).nullable(),
  engine: z.enum(["demo", "model"]),
});
export type PracticeSummary = z.infer<typeof SummarySchema>;

export function readHistory(): PracticeSummary[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .flatMap((entry) => {
        const result = SummarySchema.safeParse(entry);
        return result.success ? [result.data] : [];
      })
      .slice(0, 30);
  } catch {
    return [];
  }
}

/** Only an index is stored in the browser, never résumés or answer text. */
export function rememberSession(session: PracticeSession): boolean {
  try {
    const summary: PracticeSummary = {
      id: session.id,
      role: session.config.role,
      mode: session.config.mode,
      status: session.status,
      started_at: session.started_at,
      engine: session.engine,
      score: session.feedback?.score ?? null,
    };
    const items = [
      summary,
      ...readHistory().filter((entry) => entry.id !== session.id),
    ]
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
      .slice(0, 30);
    localStorage.setItem(KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export class PracticeError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function practiceRequest(
  path = "",
  body?: unknown,
  timeoutMs = 60000,
): Promise<PracticeSession> {
  const response = await fetch(`/api/practice${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await response.json();
  if (!response.ok)
    throw new PracticeError(
      data.error ?? "The request failed.",
      response.status,
    );
  return PracticeSessionSchema.parse(data);
}

export const MODE_LABELS: Record<string, string> = {
  general: "General interview",
  technical: "Technical interview",
  behavioral: "Behavioral interview",
  project: "Project deep dive",
  resume: "Résumé-based interview",
};
