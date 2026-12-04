"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  BookOpen,
  Check,
  Clock3,
  FileText,
  FlaskConical,
  History,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  Target,
  TrendingUp,
} from "lucide-react";
import type { PracticeSession } from "@deepinterview/shared";
import {
  MODE_LABELS,
  practiceRequest,
  readHistory,
  rememberSession,
} from "@/lib/practice-client";
import {
  answerEvidence,
  compareSessions,
  isAssessed,
  portfolioSamples,
  scoredGroups,
  sessionIdFromLink,
} from "@/lib/practice-progress";
import { PracticeShell } from "./app-shell";
import "./progress.css";

const dateLabel = (date: string) =>
  new Date(date).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const signed = (value: number) => `${value > 0 ? "+" : ""}${value.toFixed(1)}`;

function ScoreChart({ sessions }: { sessions: PracticeSession[] }) {
  const width = 720,
    height = 220,
    left = 32,
    top = 16,
    bottom = 32;
  const firstTime = Date.parse(sessions[0]!.started_at);
  const timeSpan = Date.parse(sessions.at(-1)!.started_at) - firstTime;
  const points = sessions.map((s) => ({
    x:
      left +
      ((Date.parse(s.started_at) - firstTime) / Math.max(1, timeSpan)) *
        (width - left - 20),
    y: top + (1 - s.feedback!.score! / 5) * (height - top - bottom),
    session: s,
  }));
  return (
    <div className="progress-chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-labelledby="progress-chart-title progress-chart-description"
      >
        <title id="progress-chart-title">Assessed scores over time</title>
        <desc id="progress-chart-description">
          {sessions
            .map(
              (s) =>
                `${dateLabel(s.started_at)}: ${s.feedback!.score!.toFixed(1)} out of 5`,
            )
            .join(". ")}
        </desc>
        {[0, 1, 2, 3, 4, 5].map((n) => {
          const y = top + (1 - n / 5) * (height - top - bottom);
          return (
            <g key={n}>
              <line
                x1={left}
                x2={width - 20}
                y1={y}
                y2={y}
                stroke="#e4eadf"
                strokeDasharray="3 5"
              />
              <text x={8} y={y + 4} fill="#6b7962" fontSize={11}>
                {n}
              </text>
            </g>
          );
        })}
        <polyline
          fill="none"
          stroke="#426448"
          strokeWidth={2.5}
          points={points.map((p) => `${p.x},${p.y}`).join(" ")}
        />
        {points.map(({ x, y, session: s }, i) => (
          <g key={s.id}>
            <circle
              cx={x}
              cy={y}
              r={5}
              fill="#426448"
              stroke="#fffefa"
              strokeWidth={2}
            >
              <title>
                {dateLabel(s.started_at)} · {s.feedback!.score!.toFixed(1)}/5
              </title>
            </circle>
            {(i === 0 || i === points.length - 1) && (
              <text
                x={x}
                y={height - 6}
                textAnchor={i === 0 ? "start" : "end"}
                fill="#6b7962"
                fontSize={11}
              >
                {new Date(s.started_at).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })}
              </text>
            )}
          </g>
        ))}
      </svg>
      <details className="progress-chart-data">
        <summary>Read the chart data</summary>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Score / 5</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id}>
                <td>{dateLabel(s.started_at)}</td>
                <td>{s.feedback!.score!.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function SessionSnapshot({
  session,
  label,
  sample,
}: {
  session: PracticeSession;
  label: string;
  sample: boolean;
}) {
  const feedback = session.feedback!;
  return (
    <article className="progress-snapshot">
      <div className="progress-snapshot-top">
        <span>{label}</span>
        <time dateTime={session.started_at}>
          {dateLabel(session.started_at)}
        </time>
      </div>
      <div className="progress-snapshot-score">
        {feedback.score!.toFixed(1)}
        <small>/ 5</small>
      </div>
      <p>{feedback.summary}</p>
      {(
        [
          ["What worked", feedback.strengths],
          ["Next focus", feedback.gaps],
        ] as const
      ).map(
        ([title, findings]) =>
          findings.length > 0 && (
            <section key={title}>
              <h4>{title}</h4>
              {findings.map((finding, i) => (
                <div className="progress-evidence" key={i}>
                  <strong>{finding.title}</strong>
                  <p>{finding.detail}</p>
                  {answerEvidence(session, finding.turn_ids).map((turn) => (
                    <blockquote key={turn.id}>
                      <span>Answer #{turn.id}</span>
                      {turn.text}
                    </blockquote>
                  ))}
                </div>
              ))}
            </section>
          ),
      )}
      {!sample && (
        <Link
          className="p-button p-button-outline"
          href={`/practice/${session.id}`}
        >
          Open full review
        </Link>
      )}
    </article>
  );
}

export function ProgressPortfolio() {
  const [actual, setActual] = useState<PracticeSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(0);
  const [sample, setSample] = useState(false);
  const [groupKey, setGroupKey] = useState("");
  const [beforeId, setBeforeId] = useState("");
  const [afterId, setAfterId] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [restoreLink, setRestoreLink] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [notice, setNotice] = useState("");
  const refreshVersion = useRef(0);
  const refresh = useCallback(async () => {
    const version = ++refreshVersion.current;
    setLoading(true);
    let unavailable = 0;
    const loaded: PracticeSession[] = [];
    const local = readHistory();
    for (let i = 0; i < local.length; i += 4) {
      await Promise.all(
        local.slice(i, i + 4).map(async (entry) => {
          try {
            const session = await practiceRequest(
              `/${entry.id}`,
              undefined,
              6000,
            );
            loaded.push(session);
            rememberSession(session);
          } catch {
            unavailable += 1;
          }
        }),
      );
      if (version !== refreshVersion.current) return;
    }
    setActual(
      loaded.sort(
        (a, b) => Date.parse(b.started_at) - Date.parse(a.started_at),
      ),
    );
    setFailed(unavailable);
    setLoading(false);
  }, []);
  useEffect(() => {
    void refresh();
    return () => {
      refreshVersion.current += 1;
    };
  }, [refresh]);
  const samples = useMemo(portfolioSamples, []);
  const sessions = sample ? [...samples].reverse() : actual;
  const groups = scoredGroups(sessions);
  const selected = groups.find((g) => g[0]?.id === groupKey) ?? groups[0] ?? [];
  const before = selected.find((s) => s.id === beforeId) ?? selected[0];
  const after = selected.find((s) => s.id === afterId) ?? selected.at(-1);
  const comparison = before && after ? compareSessions(before, after) : null;
  const complete = sessions.filter((s) => s.status === "complete");
  const answers = sessions.reduce(
    (sum, s) => sum + s.turns.filter((t) => t.kind === "answer").length,
    0,
  );
  const visible = sessions.filter(
    (s) =>
      (status === "all" ||
        (status === "assessed" ? isAssessed(s) : s.status === status)) &&
      `${s.config.role} ${MODE_LABELS[s.config.mode]} ${s.topics.join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );

  async function restore(event: FormEvent) {
    event.preventDefault();
    const id = sessionIdFromLink(restoreLink);
    if (!id) {
      setNotice(
        "Paste a practice session URL or an ID beginning with practice_.",
      );
      return;
    }
    setRestoring(true);
    setNotice("");
    try {
      const session = await practiceRequest(`/${id}`, undefined, 10000);
      const saved = rememberSession(session);
      setActual((current) =>
        [session, ...current.filter((s) => s.id !== id)].sort(
          (a, b) => Date.parse(b.started_at) - Date.parse(a.started_at),
        ),
      );
      setRestoreLink("");
      setSample(false);
      setNotice(
        saved
          ? "Previous interview restored to this browser’s history."
          : "Interview opened. Browser storage is unavailable; keep its link to return later.",
      );
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Could not restore that session.",
      );
    } finally {
      setRestoring(false);
    }
  }
  function switchView(next: boolean) {
    setSample(next);
    setGroupKey("");
    setBeforeId("");
    setAfterId("");
    setQuery("");
    setStatus("all");
  }

  return (
    <PracticeShell title="Your progress">
      <div className="practice-page-heading">
        <div>
          <div className="p-eyebrow">YOUR PRACTICE PORTFOLIO</div>
          <h1>See how far you’ve come.</h1>
          <p>
            Past conversations, clearer answers, and the next thing to work on.
          </p>
        </div>
        <Link className="p-button p-button-dark" href="/practice/new">
          <Plus size={17} aria-hidden />
          New interview
        </Link>
      </div>
      <div className="progress-toolbar">
        <div
          className="progress-source-tabs"
          role="group"
          aria-label="Data source"
        >
          <button aria-pressed={!sample} onClick={() => switchView(false)}>
            <History size={16} aria-hidden />
            My interview history
          </button>
          <button aria-pressed={sample} onClick={() => switchView(true)}>
            <FlaskConical size={16} aria-hidden />
            Sample portfolio
          </button>
        </div>
        <button
          className="p-button p-button-outline"
          onClick={() => void refresh()}
          disabled={loading}
        >
          <RefreshCw
            size={15}
            className={loading ? "p-spinning" : ""}
            aria-hidden
          />
          Refresh history
        </button>
      </div>
      {sample ? (
        <div className="progress-source-banner" role="status">
          <FlaskConical size={20} aria-hidden />
          <div>
            <strong>Sample portfolio · fictional results</strong>
            <p>
              These four example interviews demonstrate the layout. They are not
              your results and are never added to your history or statistics.
            </p>
          </div>
        </div>
      ) : (
        <div className="progress-private-note">
          <Check size={16} aria-hidden />
          Personal view. Nothing on this page is published or shared.
        </div>
      )}
      {!sample && failed > 0 && (
        <p className="p-notice" role="status">
          {failed} saved interview{failed === 1 ? " is" : "s are"} unavailable.
          Start the same interview server and refresh. Unavailable sessions are
          excluded from the analysis.
        </p>
      )}
      <section
        className="practice-stats progress-stats"
        aria-label="Portfolio statistics"
      >
        {[
          {
            label: "Completed interviews",
            value: complete.length,
            icon: History,
            detail: "Saved conversations to reflect on",
          },
          {
            label: "Answers practiced",
            value: answers,
            icon: BookOpen,
            detail: "Actual answers captured in your sessions",
          },
          {
            label: "Comparable score change",
            value: comparison ? `${signed(comparison.delta)} / 5` : "—",
            icon: TrendingUp,
            detail: comparison
              ? "Selected earlier → later interview"
              : "Needs two assessed interviews in one track",
          },
        ].map(({ label, value, icon: Icon, detail }) => (
          <div className="practice-stat" key={label}>
            <div>
              <span>{label}</span>
              <Icon size={18} aria-hidden />
            </div>
            <strong>{loading && !sample ? "—" : value}</strong>
            <small>{sample ? `Sample · ${detail}` : detail}</small>
          </div>
        ))}
      </section>
      <section className="p-panel progress-trend">
        <div className="p-section-heading">
          <div>
            <div className="p-eyebrow">GROWTH, WITH CONTEXT</div>
            <h2>Your score journey</h2>
            <p>Compare a consistent practice track, one interview at a time.</p>
          </div>
          <span className="progress-report-tag">
            {sample ? "Fictional demo" : "Assessed sessions only"}
          </span>
        </div>
        {groups.length > 0 ? (
          <>
            <label className="p-field progress-track">
              <span>Practice track</span>
              <select
                aria-label="Practice track"
                value={selected[0]?.id ?? ""}
                onChange={(e) => {
                  setGroupKey(e.target.value);
                  setBeforeId("");
                  setAfterId("");
                }}
              >
                {groups.map((group) => (
                  <option key={group[0]!.id} value={group[0]!.id}>
                    {group[0]!.config.role} ·{" "}
                    {MODE_LABELS[group[0]!.config.mode]} ·{" "}
                    {group[0]!.config.level} · {group[0]!.config.duration_min}{" "}
                    min · {group[0]!.topics.join(", ")}
                  </option>
                ))}
              </select>
            </label>
            <ScoreChart sessions={selected} />
            <p className="progress-method">
              Same role, mode, experience level, topics, and duration. Scores
              are model assessments, not a hiring prediction; questions and
              grading can still vary.
            </p>
          </>
        ) : (
          <div className="progress-empty">
            <TrendingUp size={32} strokeWidth={1.4} aria-hidden />
            <h3>
              {loading
                ? "Loading your practice history…"
                : "A starting point today. A trend over time."}
            </h3>
            <p>
              {loading
                ? "Checking the sessions saved in this browser."
                : "Complete two model-assessed interviews with the same settings to compare scores. Demo sessions remain in your history without a grade."}
            </p>
            {!loading && (
              <button
                className="p-button p-button-outline"
                onClick={() => switchView(true)}
              >
                Explore a sample portfolio
              </button>
            )}
          </div>
        )}
      </section>
      <section className="progress-comparison">
        <div className="p-section-heading">
          <div>
            <div className="p-eyebrow">FROM FIRST TRY TO NEXT TRY</div>
            <h2>Earlier & later</h2>
            <p>Read the evidence behind the score, not just the number.</p>
          </div>
        </div>
        {selected.length >= 2 ? (
          <>
            <div className="progress-compare-controls">
              <label className="p-field">
                <span>Earlier interview</span>
                <select
                  aria-label="Earlier interview"
                  value={before?.id ?? ""}
                  onChange={(e) => setBeforeId(e.target.value)}
                >
                  {selected.map((s) => (
                    <option key={s.id} value={s.id}>
                      {dateLabel(s.started_at)} ·{" "}
                      {s.feedback!.score!.toFixed(1)}/5
                    </option>
                  ))}
                </select>
              </label>
              <label className="p-field">
                <span>Later interview</span>
                <select
                  aria-label="Later interview"
                  value={after?.id ?? ""}
                  onChange={(e) => setAfterId(e.target.value)}
                >
                  {selected.map((s) => (
                    <option key={s.id} value={s.id}>
                      {dateLabel(s.started_at)} ·{" "}
                      {s.feedback!.score!.toFixed(1)}/5
                    </option>
                  ))}
                </select>
              </label>
              <div className="progress-delta">
                <span>Score change</span>
                <strong>{comparison ? signed(comparison.delta) : "—"}</strong>
                <small>points out of 5</small>
              </div>
            </div>
            {comparison ? (
              <div className="progress-snapshot-grid">
                <SessionSnapshot
                  session={comparison.before}
                  label="EARLIER PRACTICE"
                  sample={sample}
                />
                <SessionSnapshot
                  session={comparison.after}
                  label="LATER PRACTICE"
                  sample={sample}
                />
              </div>
            ) : (
              <p className="p-notice" role="status">
                Choose two different interviews, with the earlier session first.
              </p>
            )}
          </>
        ) : (
          <div className="p-panel progress-comparison-empty">
            <Target size={24} aria-hidden />
            <div>
              <h3>Your next interview can become your next comparison.</h3>
              <p>
                Two assessed sessions in the same track unlock this view. You
                can still review every saved conversation below.
              </p>
            </div>
          </div>
        )}
      </section>
      <section id="previous-interviews" className="p-panel progress-archive">
        <div className="p-section-heading">
          <div>
            <div className="p-eyebrow">THE WORK BEHIND THE PROGRESS</div>
            <h2>Previous interviews</h2>
            <p>Revisit the conversation, feedback, and practice steps.</p>
          </div>
          <span className="progress-report-tag">
            {sessions.length} {sample ? "examples" : "loaded sessions"}
          </span>
        </div>
        <div className="progress-archive-controls">
          <label className="progress-search">
            <Search size={17} aria-hidden />
            <input
              aria-label="Search previous interviews"
              placeholder="Search by role, mode, or topic"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label className="p-field">
            <span className="sr-only">Interview status</span>
            <select
              aria-label="Interview status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">All interviews</option>
              <option value="complete">Completed</option>
              <option value="active">In progress</option>
              <option value="assessed">Assessed</option>
            </select>
          </label>
        </div>
        {visible.length ? (
          <div className="progress-timeline">
            {visible.map((s) => (
              <article key={s.id}>
                <div className="progress-timeline-marker">
                  <FileText size={18} aria-hidden />
                </div>
                <div className="progress-timeline-content">
                  <div className="progress-timeline-heading">
                    <div>
                      <time dateTime={s.started_at}>
                        {dateLabel(s.started_at)}
                      </time>
                      <h3>{s.config.role}</h3>
                    </div>
                    <span className="progress-session-score">
                      {s.engine === "demo"
                        ? "Demo · ungraded"
                        : s.feedback?.score != null &&
                            s.feedback_status === "ready"
                          ? `${s.feedback.score.toFixed(1)} / 5`
                          : s.status === "active"
                            ? "In progress"
                            : "No assessment"}
                    </span>
                  </div>
                  <div className="progress-session-meta">
                    <span>{MODE_LABELS[s.config.mode]}</span>
                    <span>{s.config.level}</span>
                    <span>
                      <Clock3 size={13} aria-hidden />
                      {s.config.duration_min} min target
                    </span>
                  </div>
                  <p>
                    {s.feedback?.summary ??
                      (s.status === "active"
                        ? "A conversation in progress. Return when you’re ready to continue."
                        : "Conversation saved. Open the session to view or retry its review.")}
                  </p>
                  <div className="progress-topic-tags">
                    {s.topics.map((topic) => (
                      <span key={topic}>{topic}</span>
                    ))}
                  </div>
                  {s.feedback?.drills.length ? (
                    <details className="progress-session-drills">
                      <summary>
                        {s.feedback.drills.length} practice step
                        {s.feedback.drills.length === 1 ? "" : "s"} from this
                        interview
                      </summary>
                      {s.feedback.drills.map((drill, i) => (
                        <div key={i}>
                          <strong>{drill.title}</strong>
                          <p>{drill.prompt}</p>
                          <p>{drill.guidance}</p>
                        </div>
                      ))}
                    </details>
                  ) : null}
                  {!sample && (
                    <Link
                      className="p-button p-button-outline"
                      href={`/practice/${s.id}`}
                    >
                      {s.status === "active"
                        ? "Continue interview"
                        : "Open conversation & review"}
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="progress-empty">
            <History size={30} aria-hidden />
            <h3>
              {loading && !sample
                ? "Loading previous interviews…"
                : query || status !== "all"
                  ? "No matching interviews"
                  : "Your practice story starts here."}
            </h3>
            <p>
              {query || status !== "all"
                ? "Try a different search or status."
                : "Start a practice interview, or restore a previous one using its saved link below."}
            </p>
          </div>
        )}
      </section>
      {!sample && (
        <section className="p-panel progress-restore">
          <div>
            <div className="p-eyebrow">BRING YOUR EARLIER WORK WITH YOU</div>
            <h2>Have a previous interview link?</h2>
            <p>
              Restore a saved Prep AI practice session from this server. History
              uses this browser’s saved links; it doesn’t automatically list
              other users’ sessions.
            </p>
          </div>
          <form onSubmit={(event) => void restore(event)}>
            <label className="p-field">
              <span>Practice session link or ID</span>
              <input
                required
                maxLength={500}
                value={restoreLink}
                onChange={(e) => setRestoreLink(e.target.value)}
                placeholder="http://localhost:3000/practice/practice_…"
              />
            </label>
            <button
              className="p-button p-button-dark"
              disabled={restoring || loading}
              type="submit"
            >
              {restoring ? (
                <LoaderCircle size={16} className="p-spinning" aria-hidden />
              ) : (
                <Plus size={16} aria-hidden />
              )}
              Restore interview
            </button>
          </form>
          {notice && (
            <p className="p-notice" role="status">
              {notice}
            </p>
          )}
          <p className="progress-method">
            Older résumé/voice sessions use a separate report format. Open those
            through their original report links; they aren’t included in these
            text-practice score comparisons.
          </p>
        </section>
      )}
    </PracticeShell>
  );
}
