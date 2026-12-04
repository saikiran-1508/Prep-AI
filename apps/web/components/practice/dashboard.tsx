"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BriefcaseBusiness,
  Check,
  ChevronRight,
  Code2,
  FileText,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  MODE_LABELS,
  practiceRequest,
  readHistory,
  rememberSession,
  type PracticeSummary,
} from "@/lib/practice-client";
import { PracticeShell } from "./app-shell";

const modes = [
  {
    id: "technical",
    icon: Code2,
    label: "Technical interview",
    tag: "THINK IT THROUGH",
    text: "Go beyond definitions. Explain your reasoning, decisions, and trade-offs.",
    color: "sage",
  },
  {
    id: "behavioral",
    icon: MessageCircle,
    label: "Behavioral interview",
    tag: "TELL YOUR STORY",
    text: "Turn your experience into clear, specific answers that show your impact.",
    color: "peach",
  },
  {
    id: "project",
    icon: BriefcaseBusiness,
    label: "Project deep dive",
    tag: "KNOW YOUR WORK",
    text: "Discuss what you built, how it works, and the decisions you made along the way.",
    color: "lilac",
  },
];

export function Dashboard() {
  const [history, setHistory] = useState<PracticeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const refresh = useCallback(async () => {
    setLoading(true);
    const local = readHistory();
    setHistory(local);
    let failed = 0;
    for (let i = 0; i < local.length; i += 4) {
      await Promise.all(
        local.slice(i, i + 4).map(async (item) => {
          try {
            rememberSession(
              await practiceRequest(`/${item.id}`, undefined, 6000),
            );
          } catch {
            failed += 1;
          }
        }),
      );
    }
    setHistory(readHistory());
    setUnavailable(failed);
    setLoading(false);
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const completed = history.filter((s) => s.status === "complete");
  const scored = completed.filter(
    (s) => s.engine === "model" && s.score !== null,
  );
  const average = scored.length
    ? (
        scored.reduce((sum, s) => sum + (s.score ?? 0), 0) / scored.length
      ).toFixed(1)
    : "—";
  const active = history.filter((s) => s.status === "active");
  const visible = history.filter(
    (s) =>
      (filter === "all" || s.status === filter) &&
      `${s.role} ${MODE_LABELS[s.mode]}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <PracticeShell>
      <Link href="/progress" className="p-back-link">
        <TrendingUp size={16} aria-hidden />
        View your progress portfolio and earlier interviews
      </Link>
      <div className="practice-page-heading">
        <div>
          <div className="p-eyebrow">YOUR NEXT CHAPTER STARTS HERE</div>
          <h1>
            A little more ready,
            <br className="p-mobile-break" /> every day
            <span className="p-green">.</span>
          </h1>
          <p>
            A space to find your words, sharpen your thinking, and show up as
            yourself.
          </p>
        </div>
        <Link href="/practice/new" className="p-button p-button-dark">
          <Plus size={17} aria-hidden />
          New interview
        </Link>
      </div>
      <section className="practice-hero" aria-labelledby="hero-title">
        <div className="practice-hero-copy">
          <span className="p-pill">
            <span />
            YOUR PERSONAL INTERVIEW PARTNER
          </span>
          <h2 id="hero-title">
            Less second-guessing.
            <br />
            <em>More real practice.</em>
          </h2>
          <p>
            An interviewer that listens, picks up on what you say, and asks the
            questions that help you go deeper.
          </p>
          <div className="practice-hero-actions">
            <Link href="/practice/new" className="p-button p-button-dark">
              Let’s practice
              <ArrowRight size={17} aria-hidden />
            </Link>
            <a href="#practice-modes" className="p-text-link">
              Explore practice modes
              <ArrowDown size={15} aria-hidden />
            </a>
          </div>
          <div className="practice-hero-facts">
            <span>
              <Check size={13} aria-hidden />
              No résumé required
            </span>
            <span>
              <Check size={13} aria-hidden />
              Your pace, your focus
            </span>
          </div>
        </div>
        <div className="practice-hero-art" aria-hidden>
          <div className="p-orbit p-orbit-one" />
          <div className="p-orbit p-orbit-two" />
          <div className="p-orbit p-orbit-three" />
          <div className="practice-audio-core">
            <AudioLines size={64} strokeWidth={1.3} />
          </div>
          <div className="practice-art-caption">
            <span className="p-live-dot" />A conversation, built around you.
          </div>
          <span className="p-art-spark p-spark-one">✦</span>
          <span className="p-art-spark p-spark-two">✦</span>
          <div className="practice-question-note">
            <span>FOLLOW THE CONVERSATION</span>“What led you to that decision?”
          </div>
        </div>
      </section>
      <section className="practice-stats" aria-label="Practice activity">
        {[
          {
            icon: AudioLines,
            label: "Interviews completed",
            value: completed.length,
            detail: "Every conversation is a step forward",
          },
          {
            icon: TrendingUp,
            label: "Average assessed score",
            value: average,
            detail: scored.length
              ? `Out of 5 · ${scored.length} assessed sessions`
              : "Available after a model-assessed interview",
          },
          {
            icon: Target,
            label: "Ready to continue",
            value: active.length,
            detail: "Pick up a saved practice session",
          },
        ].map(({ icon: Icon, label, value, detail }) => (
          <div className="practice-stat" key={label}>
            <div>
              <span>{label}</span>
              <Icon size={18} aria-hidden />
            </div>
            <strong>{loading && !history.length ? "—" : value}</strong>
            <small>{detail}</small>
          </div>
        ))}
      </section>
      <section id="practice-modes">
        <div className="p-section-heading">
          <div>
            <h2>Make it your kind of practice</h2>
            <p>Different conversations. The same goal: feeling prepared.</p>
          </div>
          <Link href="/practice/new" className="p-text-link">
            All modes
            <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
        <div className="practice-mode-grid">
          {modes.map(({ id, icon: Icon, label, tag, text, color }) => (
            <Link
              href={`/practice/new?mode=${id}`}
              className={`practice-mode p-${color}`}
              key={id}
            >
              <div className="practice-mode-top">
                <span className="practice-mode-icon">
                  <Icon size={23} strokeWidth={1.5} aria-hidden />
                </span>
                <ArrowRight size={19} aria-hidden />
              </div>
              <span className="p-eyebrow">{tag}</span>
              <h3>{label}</h3>
              <p>{text}</p>
              <span className="practice-mode-footer">
                Start a conversation
                <ChevronRight size={15} aria-hidden />
              </span>
            </Link>
          ))}
        </div>
      </section>
      <div className="practice-lower-grid">
        <section id="history" className="p-panel practice-history">
          <div className="p-section-heading">
            <div>
              <h2>Your conversations</h2>
              <p>Keep the progress. Pick up where you left off.</p>
            </div>
            <button
              className="p-icon-button"
              aria-label="Refresh history"
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCw
                size={17}
                className={loading ? "p-spinning" : ""}
                aria-hidden
              />
            </button>
          </div>
          <div className="practice-history-tools">
            <div
              className="practice-tabs"
              role="group"
              aria-label="Filter interviews"
            >
              {(
                [
                  ["all", "All"],
                  ["active", "In progress"],
                  ["complete", "Completed"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={filter === id}
                  className={filter === id ? "selected" : ""}
                  onClick={() => setFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="practice-search">
              <Search size={15} aria-hidden />
              <input
                aria-label="Search interviews"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>
          {unavailable > 0 && (
            <p className="p-notice" role="status">
              Showing saved details. {unavailable} session
              {unavailable === 1 ? " could" : "s could"} not be refreshed from
              the interview service.
            </p>
          )}
          {visible.length ? (
            <div className="practice-history-list">
              {visible.map((s) => (
                <Link
                  href={`/practice/${s.id}`}
                  key={s.id}
                  className="practice-history-row"
                >
                  <span className="practice-history-icon">
                    <AudioLines size={19} aria-hidden />
                  </span>
                  <div>
                    <strong>{s.role}</strong>
                    <small>
                      {MODE_LABELS[s.mode]} ·{" "}
                      {new Date(s.started_at).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                      {s.engine === "demo" ? " · Demo" : ""}
                    </small>
                  </div>
                  <span
                    className={`p-status ${s.status === "complete" ? "p-status-done" : ""}`}
                  >
                    {s.status === "complete" ? "Completed" : "Continue"}
                  </span>
                  <ChevronRight size={16} aria-hidden />
                </Link>
              ))}
            </div>
          ) : (
            <div className="practice-empty">
              <span className="practice-empty-icon">
                <MessageCircle size={24} strokeWidth={1.5} aria-hidden />
              </span>
              <h3>
                {query || filter !== "all"
                  ? "No matching conversations"
                  : "Your first conversation is ahead of you"}
              </h3>
              <p>
                {query || filter !== "all"
                  ? "Try another search or filter."
                  : "You don’t need a perfect answer to start. Just a place to practice."}
              </p>
              {!query && filter === "all" && (
                <Link href="/practice/new" className="p-text-link">
                  Start your first interview
                  <ArrowRight size={16} aria-hidden />
                </Link>
              )}
            </div>
          )}
          <div className="practice-history-footnote">
            History lists sessions opened in this browser. Conversations are
            saved on your interview server.
          </div>
        </section>
        <aside className="practice-journey p-panel">
          <span className="p-eyebrow">A SIMPLE WAY FORWARD</span>
          <h2>Practice with purpose.</h2>
          <p>
            You bring the experience.
            <br />
            We’ll help you tell the story.
          </p>
          <ol>
            {[
              {
                title: "Have a conversation",
                text: "Pick a focus and start talking it through.",
                done: history.length > 0,
              },
              {
                title: "Find your next step",
                text: "Review feedback from your actual answers.",
                done: scored.length > 0,
              },
              {
                title: "Go one layer deeper",
                text: "Return with a clearer, stronger explanation.",
                done: completed.length > 1,
              },
            ].map((item, i) => (
              <li key={item.title}>
                <span className={item.done ? "done" : ""}>
                  {item.done ? <Check size={14} aria-hidden /> : `0${i + 1}`}
                </span>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.text}</small>
                </div>
              </li>
            ))}
          </ol>
          <Link
            href="/practice/new?mode=resume"
            className="practice-resume-link"
          >
            <FileText size={17} aria-hidden />
            <span>Have a résumé? Make it personal.</span>
            <ArrowUpRight size={15} aria-hidden />
          </Link>
        </aside>
      </div>
    </PracticeShell>
  );
}
