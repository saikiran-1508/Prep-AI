"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  Clock3,
  FileText,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  PracticeConfigSchema,
  type PracticeConfig,
} from "@deepinterview/shared";
import {
  MODE_LABELS,
  practiceRequest,
  rememberSession,
} from "@/lib/practice-client";
import { PracticeShell } from "./app-shell";

export function NewPractice({ initialMode }: { initialMode?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<PracticeConfig["mode"]>(
    (initialMode && Object.hasOwn(MODE_LABELS, initialMode)
      ? initialMode
      : "general") as PracticeConfig["mode"],
  );
  const [role, setRole] = useState("");
  const [level, setLevel] = useState<PracticeConfig["level"]>("mid");
  const [topics, setTopics] = useState("");
  const [duration, setDuration] = useState(15);
  const [resume, setResume] = useState("");
  const [jd, setJd] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const input = PracticeConfigSchema.safeParse({
      mode,
      role,
      level,
      topics: topics
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      duration_min: duration,
      resume,
      job_description: jd,
    });
    if (!input.success) {
      setError(input.error.issues[0]?.message ?? "Check your settings.");
      return;
    }
    if (mode === "resume" && !resume.trim()) {
      setError("Paste your résumé below, or choose another practice mode.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const session = await practiceRequest("", input.data);
      rememberSession(session);
      router.push(`/practice/${session.id}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not start the interview.",
      );
      setBusy(false);
    }
  }
  return (
    <PracticeShell title="New interview">
      <Link href="/" className="p-back-link">
        <ArrowLeft size={16} aria-hidden />
        Back to overview
      </Link>
      <div className="practice-page-heading">
        <div>
          <div className="p-eyebrow">A CONVERSATION THAT FITS YOU</div>
          <h1>What are we practicing?</h1>
          <p>A few details help your interviewer ask better questions.</p>
        </div>
      </div>
      <div className="practice-setup-grid">
        <form
          className="p-panel practice-setup-form"
          onSubmit={(event) => void submit(event)}
        >
          <fieldset disabled={busy}>
            <legend className="p-form-heading">
              01 <span>Choose your focus</span>
            </legend>
            <div className="practice-mode-options">
              {Object.entries(MODE_LABELS).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={mode === id}
                  className={mode === id ? "selected" : ""}
                  onClick={() => setMode(id as PracticeConfig["mode"])}
                >
                  <span>{label}</span>
                  {mode === id && <Check size={16} aria-hidden />}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={busy}>
            <legend className="p-form-heading">
              02 <span>Set the scene</span>
            </legend>
            <label className="p-field">
              <span>What role are you preparing for?</span>
              <input
                required
                minLength={2}
                maxLength={100}
                placeholder="e.g. Frontend engineer, Product manager"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              />
            </label>
            <div className="p-field-row">
              <label className="p-field">
                <span>Experience level</span>
                <select
                  value={level}
                  onChange={(e) =>
                    setLevel(e.target.value as PracticeConfig["level"])
                  }
                >
                  {[
                    ["intern", "Student / Intern"],
                    ["junior", "Junior"],
                    ["mid", "Mid-level"],
                    ["senior", "Senior"],
                    ["staff", "Staff"],
                    ["principal", "Principal"],
                  ].map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="p-field">
                <span>Time to practice</span>
                <select
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                >
                  {[5, 10, 15, 20, 30, 45].map((m) => (
                    <option value={m} key={m}>
                      {m} minutes
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="p-field">
              <span>
                Topics to explore <small>Optional</small>
              </span>
              <input
                maxLength={600}
                placeholder="e.g. React, API design, leadership"
                value={topics}
                onChange={(e) => setTopics(e.target.value)}
              />
              <small>
                Separate up to 8 topics with commas. Leave blank for a balanced
                interview.
              </small>
            </label>
          </fieldset>
          <fieldset disabled={busy}>
            <legend className="p-form-heading">
              03{" "}
              <span>
                Add your context{" "}
                <small>
                  {mode === "resume" ? "Résumé required" : "Optional"}
                </small>
              </span>
            </legend>
            <details
              className="practice-context"
              open={mode === "resume" ? true : undefined}
            >
              <summary>
                <FileText size={17} aria-hidden />
                Résumé & job description<span>Make it personal</span>
              </summary>
              <label className="p-field">
                <span>Your résumé</span>
                <textarea
                  rows={5}
                  maxLength={20000}
                  value={resume}
                  onChange={(e) => setResume(e.target.value)}
                  placeholder="Paste résumé text. Your interviewer can explore the projects and experience you describe."
                />
              </label>
              <label className="p-field">
                <span>
                  Job description <small>Optional</small>
                </span>
                <textarea
                  rows={4}
                  maxLength={12000}
                  value={jd}
                  onChange={(e) => setJd(e.target.value)}
                  placeholder="Paste the role requirements to focus the conversation."
                />
              </label>
            </details>
          </fieldset>
          {error && (
            <div className="p-error" role="alert">
              {error}
            </div>
          )}
          <div className="practice-form-submit">
            <span>
              <ShieldCheck size={15} aria-hidden />
              Saved on your interview server
            </span>
            <button
              className="p-button p-button-dark"
              type="submit"
              disabled={busy}
            >
              {busy ? (
                <>
                  <LoaderCircle size={17} className="p-spinning" aria-hidden />
                  Starting…
                </>
              ) : (
                <>
                  Start interview
                  <ArrowRight size={17} aria-hidden />
                </>
              )}
            </button>
          </div>
        </form>
        <aside className="practice-setup-note">
          <span className="practice-note-icon">
            <AudioLines size={30} strokeWidth={1.4} aria-hidden />
          </span>
          <h2>
            No perfect answers.
            <br />
            <em>Just honest practice.</em>
          </h2>
          <p>
            Your interviewer will listen to your answers and explore the
            details. You can ask for clarification, skip a question, or finish
            whenever you need.
          </p>
          <ul>
            <li>
              <Sparkles size={18} aria-hidden />
              <div>
                <strong>Follow-ups that follow you</strong>
                <span>Explore the reasoning behind what you say.</span>
              </div>
            </li>
            <li>
              <Clock3 size={18} aria-hidden />
              <div>
                <strong>A little time, well spent</strong>
                <span>Up to {duration} minutes. Go at your own pace.</span>
              </div>
            </li>
            <li>
              <FileText size={18} aria-hidden />
              <div>
                <strong>Something to take away</strong>
                <span>A saved conversation and focused practice steps.</span>
              </div>
            </li>
          </ul>
          <p className="p-notice">
            Without a configured model, you’ll enter a labeled rule-based demo.
            Demo sessions don’t receive an AI score.
          </p>
        </aside>
      </div>
    </PracticeShell>
  );
}
