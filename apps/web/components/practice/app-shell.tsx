"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  AudioLines,
  BookOpen,
  ChevronRight,
  CircleHelp,
  History,
  LayoutDashboard,
  Plus,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import "./practice.css";

export function PracticeShell({
  children,
  title = "Overview",
}: {
  children: ReactNode;
  title?: string;
}) {
  const pathname = usePathname();
  const links = [
    {
      href: "/",
      label: "Overview",
      icon: LayoutDashboard,
      active: pathname === "/",
    },
    {
      href: "/practice/new",
      label: "Practice interview",
      icon: AudioLines,
      active: pathname.startsWith("/practice"),
    },
    {
      href: "/progress",
      label: "Progress portfolio",
      icon: TrendingUp,
      active: pathname === "/progress",
    },
    {
      href: "/#history",
      label: "Interview history",
      icon: History,
      active: false,
    },
    {
      href: "/prep",
      label: "Study coach preview",
      icon: BookOpen,
      active: false,
    },
  ];
  return (
    <div className="practice-app">
      <a className="practice-skip" href="#practice-main">
        Skip to content
      </a>
      <aside className="practice-sidebar">
        <Link href="/" className="practice-brand" aria-label="Prep AI home">
          <span className="practice-brand-mark">
            <AudioLines size={23} aria-hidden />
          </span>
          <span>
            Prep AI
            <span className="practice-brand-caption">
              A LITTLE PRACTICE. A BIG DIFFERENCE.
            </span>
          </span>
        </Link>
        <div className="practice-nav-label">YOUR WORKSPACE</div>
        <nav aria-label="Main navigation" className="practice-nav">
          {links.map(({ href, label, icon: Icon, active }) => (
            <Link
              key={href}
              href={href}
              className={active ? "is-active" : ""}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={18} aria-hidden />
              <span>{label}</span>
              {active && <span className="practice-nav-dot" />}
            </Link>
          ))}
        </nav>
        <Link
          href="/practice/new"
          className="p-button p-button-dark practice-sidebar-cta"
        >
          <Plus size={16} aria-hidden />
          New interview
        </Link>
        <div className="practice-sidebar-bottom">
          <div className="practice-sidebar-note">
            <Sparkles size={18} aria-hidden />
            <strong>Confidence is a skill.</strong>
            <p>
              Build it one conversation at a time. Your next interview starts
              here.
            </p>
          </div>
          <Link className="practice-voice-link" href="/setup">
            <CircleHelp size={16} aria-hidden />
            Résumé & voice setup
            <ArrowUpRight size={14} aria-hidden />
          </Link>
          <div className="practice-local-profile">
            <span>Y</span>
            <div>
              <strong>Your workspace</strong>
              <small>Local practice · no account needed</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="practice-content">
        <header className="practice-topbar">
          <div>
            Workspace
            <ChevronRight size={14} aria-hidden />
            <strong>{title}</strong>
          </div>
          <span className="practice-private">
            <span />
            Personal practice
          </span>
        </header>
        <main id="practice-main" className="practice-main">
          {children}
        </main>
        <footer className="practice-footer">
          <span>Made for the work that comes before the opportunity.</span>
          <span>Practice. Reflect. Improve.</span>
        </footer>
      </div>
    </div>
  );
}
