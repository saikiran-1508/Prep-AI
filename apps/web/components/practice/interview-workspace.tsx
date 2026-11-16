"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  Clock3,
  Download,
  FileText,
  LoaderCircle,
  MessageCircle,
  RefreshCw,
  Send,
  SkipForward,
  Square,
  Target,
} from "lucide-react";
import type { PracticeSession } from "@deepinterview/shared";
import {
  MODE_LABELS,
  PracticeError,
  practiceRequest,
  rememberSession,
} from "@/lib/practice-client";
import { PracticeShell } from "./app-shell";

type ReplyBody = {
  action: "answer" | "skip" | "finish";
  text: string;
  expected_revision: number;
  request_id: string;
};

export function InterviewWorkspace({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [tab, setTab] = useState<"conversation" | "feedback">("conversation");
  const [storageBlocked, setStorageBlocked] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const pending = useRef<ReplyBody | null>(null);
  const feedbackInFlight = useRef(false);
  const transcript = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const accept = useCallback((next: PracticeSession) => {
    setSession(next);
    setStorageBlocked(!rememberSession(next));
  }, []);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = await practiceRequest(`/${sessionId}`);
      accept(next);
      if (next.status === "complete") setTab("feedback");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load this interview.",
      );
    } finally {
      setLoading(false);
    }
  }, [sessionId, accept]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!session || session.status !== "active") return;
    const tick = () =>
      setElapsed(
        Math.max(
          0,
          Math.floor((Date.now() - Date.parse(session.started_at)) / 1000),
        ),
      );
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [session?.started_at, session?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tab === "conversation" && transcript.current) {
      transcript.current.scrollTop = transcript.current.scrollHeight;
    }
  }, [loading, session?.turns.length, tab]);

  const getFeedback = useCallback(async () => {
    if (feedbackInFlight.current) return;
    feedbackInFlight.current = true;
    setFeedbackBusy(true);
    setError("");
    try {
      accept(await practiceRequest(`/${sessionId}/feedback`, {}));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Feedback is unavailable. Your conversation is saved.",
      );
    } finally {
      feedbackInFlight.current = false;
      setFeedbackBusy(false);
    }
  }, [accept, sessionId]);
  useEffect(() => {
    if (session?.status === "complete" && session.feedback_status === "pending")
      void getFeedback();
  }, [session?.status, session?.feedback_status, getFeedback]);

  async function send(action: ReplyBody["action"]) {
    if (!session || busy || (action === "answer" && !draft.trim())) return;
    const text = action === "answer" ? draft.trim() : "";
    const existing = pending.current;
    const body: ReplyBody =
      existing && existing.action === action && existing.text === text
        ? existing
        : {
            action,
            text,
            expected_revision: session.revision,
            request_id: crypto.randomUUID(),
          };
    pending.current = body;
    setBusy(true);
    setError("");
    try {
      const next = await practiceRequest(`/${sessionId}/reply`, body);
      accept(next);
      pending.current = null;
      if (action === "answer") setDraft("");
      if (next.status === "complete") setTab("feedback");
      else setTimeout(() => input.current?.focus(), 0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not send. Your draft is still here.",
      );
      if (err instanceof PracticeError && err.status === 409) {
        pending.current = null;
        try {
          accept(await practiceRequest(`/${sessionId}`));
        } catch {
          /* Keep the draft and original error. */
        }
      }
    } finally {
      setBusy(false);
    }
  }
  function exportConversation() {
    if (!session) return;
    const text = [
      `${session.config.role} — ${MODE_LABELS[session.config.mode]}`,
      session.started_at,
      `Mode: ${session.engine}`,
      "",
      ...session.turns.map(
        (t) =>
          `${t.role === "interviewer" ? "Interviewer" : "You"}: ${t.text}\n`,
      ),
      session.feedback?.summary ?? "",
    ].join("\n");
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `interview-${session.id.slice(-8)}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function showEvidence(id: number) {
    setTab("conversation");
    setTimeout(
      () =>
        document
          .getElementById(`turn-${id}`)
          ?.scrollIntoView({ block: "center", behavior: "instant" }),
      0,
    );
  }
  if (loading)
    return (
      <PracticeShell title="Interview">
        <div className="practice-loading" role="status">
          <LoaderCircle className="p-spinning" size={25} aria-hidden />
          Opening your conversation…
        </div>
      </PracticeShell>
    );
  if (!session)
    return (
      <PracticeShell title="Interview">
        <div className="practice-empty p-panel">
          <MessageCircle size={30} aria-hidden />
          <h1>Let’s reconnect.</h1>
          <p role="alert">{error}</p>
          <button
            className="p-button p-button-dark"
            onClick={() => void load()}
          >
            <RefreshCw size={16} aria-hidden />
            Try again
          </button>
          <Link href="/" className="p-text-link">
            Back to overview
          </Link>
        </div>
      </PracticeShell>
    );
  const answers = session.turns.filter((t) => t.kind === "answer").length;
  const report = session.feedback;
  return (
    <PracticeShell
      title={
        session.status === "complete"
          ? "Interview review"
          : "Practice interview"
      }
    >
      <Link href="/" className="p-back-link">
        <ArrowLeft size={16} aria-hidden />
        Back to overview
      </Link>
      <div className="practice-page-heading practice-session-heading">
        <div>
          <div className="p-eyebrow">{MODE_LABELS[session.config.mode]}</div>
          <h1>{session.config.role}</h1>
          <p>
            {session.config.level.charAt(0).toUpperCase() +
              session.config.level.slice(1)}{" "}
            level · {session.config.duration_min} minute practice ·{" "}
            {session.status === "complete"
              ? "Conversation saved"
              : "One question at a time"}
          </p>
        </div>
        <div className="practice-session-actions">
          {session.status === "active" && (
            <span className="practice-timer">
              <Clock3 size={16} aria-hidden />
              {Math.floor(elapsed / 60)
                .toString()
                .padStart(2, "0")}
              :{(elapsed % 60).toString().padStart(2, "0")}
            </span>
          )}
          <button
            className="p-button p-button-outline"
            onClick={exportConversation}
          >
            <Download size={16} aria-hidden />
            Export
          </button>
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {!busy && session.turns.at(-1)?.role === "interviewer"
          ? session.turns.at(-1)?.text
          : ""}
      </p>
      {session.status === "active" &&
        elapsed >= session.config.duration_min * 60 && (
          <p className="p-notice" role="status">
            Your practice time is up. You can send a final answer or finish to
            review the conversation.
          </p>
        )}
      {session.engine === "demo" && (
        <div className="p-notice practice-demo-notice">
          <strong>Demo interview</strong>
          <span>
            Follow-ups use simple rules. Connect an LLM on your interview server
            for semantic follow-ups and assessed feedback. No AI score is
            assigned in this mode.
          </span>
        </div>
      )}
      {storageBlocked && (
        <p className="p-notice" role="status">
          Browser storage is unavailable. Bookmark this page to return to your
          saved interview.
        </p>
      )}
      {error && (
        <div className="p-error" role="alert">
          {error}
        </div>
      )}
      <div className="practice-workspace-grid">
        <section className="p-panel practice-conversation-panel">
          <div className="practice-conversation-top">
            <div
              className="practice-tabs"
              role="group"
              aria-label="Interview view"
            >
              <button
                className={tab === "conversation" ? "selected" : ""}
                aria-pressed={tab === "conversation"}
                onClick={() => setTab("conversation")}
              >
                <MessageCircle size={15} aria-hidden />
                Conversation
              </button>
              {session.status === "complete" && (
                <button
                  className={tab === "feedback" ? "selected" : ""}
                  aria-pressed={tab === "feedback"}
                  onClick={() => setTab("feedback")}
                >
                  <FileText size={15} aria-hidden />
                  Your review
                </button>
              )}
            </div>
            <span className="p-status p-status-done">
              <span className="p-live-dot" />
              {session.status === "complete" ? "Saved" : "In progress"}
            </span>
          </div>
          {tab === "conversation" ? (
            <>
              <div
                ref={transcript}
                className="practice-transcript"
                aria-label="Interview transcript"
                aria-busy={busy}
              >
                {session.turns.map((turn) => (
                  <article
                    id={`turn-${turn.id}`}
                    key={turn.id}
                    className={`practice-turn ${turn.role === "candidate" ? "practice-turn-you" : ""}`}
                  >
                    <span className="practice-speaker-icon">
                      {turn.role === "candidate" ? (
                        "Y"
                      ) : (
                        <AudioLines size={17} aria-hidden />
                      )}
                    </span>
                    <div>
                      <header>
                        <strong>
                          {turn.role === "candidate"
                            ? "You"
                            : "Your interviewer"}
                        </strong>
                        <span>
                          {turn.kind === "followup"
                            ? "Following your answer"
                            : turn.kind === "clarification"
                              ? "Clarification"
                              : turn.kind === "skip"
                                ? "Skipped"
                                : ""}
                        </span>
                      </header>
                      <p>{turn.text}</p>
                    </div>
                  </article>
                ))}
                {busy && (
                  <div className="practice-thinking" role="status">
                    <LoaderCircle
                      size={16}
                      className="p-spinning"
                      aria-hidden
                    />
                    Listening to your answer and finding the next question…
                  </div>
                )}
              </div>
              {session.status === "active" ? (
                <form
                  className="practice-composer"
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void send("answer");
                  }}
                >
                  <label htmlFor="practice-answer">Your answer</label>
                  <textarea
                    ref={input}
                    id="practice-answer"
                    placeholder="Take your time. Explain it as you would to a real interviewer…"
                    rows={4}
                    maxLength={6000}
                    value={draft}
                    disabled={busy}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                        e.preventDefault();
                        void send("answer");
                      }
                    }}
                  />
                  <div>
                    <small>{draft.length}/6000 · Ctrl/⌘ + Enter to send</small>
                    <button
                      type="submit"
                      className="p-button p-button-dark"
                      disabled={busy || !draft.trim()}
                    >
                      {busy ? (
                        <LoaderCircle
                          size={16}
                          className="p-spinning"
                          aria-hidden
                        />
                      ) : (
                        <Send size={16} aria-hidden />
                      )}
                      Send answer
                    </button>
                  </div>
                </form>
              ) : (
                <div className="practice-conversation-ended">
                  <Check size={17} aria-hidden />
                  This conversation is complete.
                  <button
                    className="p-text-link"
                    onClick={() => setTab("feedback")}
                  >
                    See your review
                    <ArrowRight size={15} aria-hidden />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="practice-feedback">
              <div className="p-eyebrow">A MOMENT TO REFLECT</div>
              <h2>Every answer is a starting point.</h2>
              {feedbackBusy ? (
                <div className="practice-loading" role="status">
                  <LoaderCircle className="p-spinning" size={22} aria-hidden />
                  Reviewing your conversation…
                </div>
              ) : report ? (
                <>
                  <div className="practice-report-summary">
                    {report.score !== null && (
                      <div className="practice-score">
                        <strong>{report.score.toFixed(1)}</strong>
                        <span>/ 5</span>
                      </div>
                    )}
                    <p>{report.summary}</p>
                  </div>
                  {[
                    {
                      title: "What came through",
                      items: report.strengths,
                      style: "strength",
                    },
                    {
                      title: "Where to go deeper",
                      items: report.gaps,
                      style: "gap",
                    },
                  ].map(
                    ({ title, items, style }) =>
                      items.length > 0 && (
                        <section
                          className={`practice-findings p-${style}`}
                          key={title}
                        >
                          <h3>{title}</h3>
                          {items.map((item, i) => (
                            <article key={i}>
                              <strong>{item.title}</strong>
                              <p>{item.detail}</p>
                              <div>
                                {item.turn_ids.map((id) => (
                                  <button
                                    className="p-evidence"
                                    key={id}
                                    onClick={() => showEvidence(id)}
                                  >
                                    Answer #{id}
                                    <ArrowRight size={12} aria-hidden />
                                  </button>
                                ))}
                              </div>
                            </article>
                          ))}
                        </section>
                      ),
                  )}
                  {report.drills.length > 0 && (
                    <section className="practice-drills">
                      <h3>Your next practice steps</h3>
                      <p>Try these prompts before your next interview.</p>
                      {report.drills.map((drill, i) => (
                        <details key={i}>
                          <summary>
                            <span>0{i + 1}</span>
                            {drill.title}
                            <ArrowDownIcon />
                          </summary>
                          <p>{drill.prompt}</p>
                          <div>
                            <strong>A way to approach it</strong>
                            <p>{drill.guidance}</p>
                          </div>
                        </details>
                      ))}
                    </section>
                  )}
                  <Link
                    href={`/practice/new?mode=${session.config.mode}`}
                    className="p-button p-button-dark"
                  >
                    Practice again
                    <ArrowRight size={16} aria-hidden />
                  </Link>
                </>
              ) : (
                <div className="practice-empty">
                  <FileText size={25} aria-hidden />
                  <h3>Your conversation is saved.</h3>
                  <p>
                    Feedback is currently unavailable. You can retry without
                    repeating the interview.
                  </p>
                  <button
                    disabled={feedbackBusy}
                    className="p-button p-button-dark"
                    onClick={() => void getFeedback()}
                  >
                    <RefreshCw size={16} aria-hidden />
                    Retry review
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
        <aside className="practice-session-aside">
          <div className="practice-interviewer-card">
            <span className="practice-interviewer-orb">
              <AudioLines size={38} strokeWidth={1.3} aria-hidden />
            </span>
            <h2>A thoughtful conversation.</h2>
            <p>Take a breath, think out loud, and make it your own.</p>
            <span className="p-pill">
              {session.engine === "demo" ? "RULE-BASED DEMO" : "AI INTERVIEWER"}
            </span>
          </div>
          <div className="p-panel practice-topics">
            <div className="p-eyebrow">YOUR CONVERSATION MAP</div>
            <h3>Room to explore</h3>
            <ol>
              {session.topics.map((topic, i) => (
                <li
                  key={i}
                  className={i === session.topic_index ? "current" : ""}
                >
                  <span>
                    {i < session.topic_index ? (
                      <Check size={13} aria-hidden />
                    ) : (
                      String(i + 1).padStart(2, "0")
                    )}
                  </span>
                  {topic}
                </li>
              ))}
            </ol>
            <small>
              <Target size={14} aria-hidden />
              {answers} answer{answers === 1 ? "" : "s"} captured ·{" "}
              {Math.min(session.topic_index + 1, session.topics.length)} topics
              visited
            </small>
          </div>
          {session.status === "active" && (
            <div className="practice-interview-controls">
              <button
                className="p-button p-button-outline"
                disabled={busy}
                onClick={() => void send("skip")}
              >
                <SkipForward size={16} aria-hidden />
                Skip question
              </button>
              <button
                className="p-button p-button-quiet"
                disabled={busy}
                onClick={() => void send("finish")}
              >
                <Square size={13} aria-hidden />
                Finish & review
              </button>
              <p>
                You can leave and return to this page. Your saved answers stay
                here.
              </p>
            </div>
          )}
        </aside>
      </div>
    </PracticeShell>
  );
}
function ArrowDownIcon() {
  return (
    <span className="practice-detail-plus" aria-hidden>
      +
    </span>
  );
}
