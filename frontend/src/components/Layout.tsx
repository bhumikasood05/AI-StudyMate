import {
  BarChart3, BookOpen, Brain, FileUp, Flame, GraduationCap, Layers, LayoutDashboard,
  Library, Menu, MessageSquare, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { api, type Health } from "../api";
import { useStudy } from "../context/StudyContext";
import CommandPalette from "./CommandPalette";
import FocusTimer from "./FocusTimer";
import { Kbd, ProgressRing } from "./ui";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/library", label: "Library", icon: Library },
  { to: "/upload", label: "Upload PDF", icon: FileUp },
  { to: "/chat", label: "Document Chat", icon: MessageSquare },
  { to: "/learn", label: "Study Notes", icon: BookOpen },
  { to: "/quiz", label: "Quiz Center", icon: Brain },
  { to: "/flashcards", label: "Flashcards", icon: Layers },
  { to: "/progress", label: "Progress", icon: BarChart3 },
];

function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className={`flex items-center gap-2.5 ${collapsed ? "justify-center" : ""}`}>
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-md shadow-brand-600/30">
        <GraduationCap className="h-5 w-5" />
      </div>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="font-display text-base font-extrabold text-ink dark:text-white">AI StudyMate</div>
          <div className="text-[11px] font-medium text-slate-400">Your study studio</div>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const location = useLocation();
  const { theme, toggleTheme, activity, dailyGoal, setCommandOpen } = useStudy();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);

  const goalPct = Math.min(100, Math.round((activity.points / dailyGoal) * 100));

  const renderLinks = (isCollapsed: boolean) => (
    <nav className="mt-5 space-y-1" aria-label="Main">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          title={isCollapsed ? label : undefined}
          className={({ isActive }) =>
            `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              isCollapsed ? "justify-center px-2" : ""
            } ${
              isActive
                ? "bg-gradient-to-r from-brand-600/12 to-violet-600/10 text-brand-700 ring-1 ring-brand-500/20 dark:from-brand-500/25 dark:to-violet-500/15 dark:text-brand-200 dark:ring-brand-400/25"
                : "text-slate-600 hover:bg-slate-100 hover:text-ink dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
            }`
          }
        >
          <Icon className="h-[18px] w-[18px] shrink-0" />
          {!isCollapsed && <span className="truncate">{label}</span>}
        </NavLink>
      ))}
    </nav>
  );

  const renderFooter = (isCollapsed: boolean) => (
    <div className="space-y-3 pt-4">
      <FocusTimer compact={isCollapsed} />

      {!isCollapsed && (
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/80 p-2.5 dark:border-white/10 dark:bg-white/[0.04]">
          <ProgressRing value={goalPct} size={40} stroke={5} colorClass={goalPct >= 100 ? "text-emerald-500" : "text-brand-500"}>
            <span className="text-[10px] font-extrabold text-ink dark:text-white">{goalPct}%</span>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-xs font-bold text-ink dark:text-white">
              <Flame className={`h-3.5 w-3.5 ${activity.streak > 0 ? "text-amber-500" : "text-slate-400"}`} />
              <span>{activity.streak || 0} day streak</span>
            </div>
            <div className="text-[11px] text-slate-400">
              {activity.points}/{dailyGoal} daily XP
            </div>
          </div>
        </div>
      )}

      <div className={`flex items-center gap-2 ${isCollapsed ? "flex-col" : ""}`}>
        <button
          onClick={toggleTheme}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300 dark:hover:bg-white/10 ${
            isCollapsed ? "w-full px-2" : "flex-1"
          }`}
        >
          {theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-brand-600" />}
          {!isCollapsed && <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>}
        </button>
        <button
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden cursor-pointer rounded-xl border border-slate-200/80 bg-white/80 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-ink dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-400 dark:hover:bg-white/10 lg:block"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      {health && !isCollapsed && (
        <div className="flex items-center justify-between px-1 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5 font-medium">
            <span className={`h-2 w-2 rounded-full ${health.demo_mode ? "bg-amber-400" : "bg-emerald-500"}`} />
            {health.demo_mode ? "Offline demo AI" : `AI: ${health.ai_provider}`}
          </span>
          <span>{health.embeddings}</span>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      <CommandPalette />

      {/* Desktop sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white/85 p-4 backdrop-blur-xl transition-[width] duration-200 dark:border-white/[0.07] dark:bg-[#101325]/90 lg:flex ${
          collapsed ? "w-[78px]" : "w-[264px]"
        }`}
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Brand collapsed={collapsed} />
          <button
            onClick={() => setCommandOpen(true)}
            className={`mt-4 flex w-full cursor-pointer items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-xs font-medium text-slate-400 transition hover:border-brand-300 hover:text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-brand-400/40 dark:hover:text-slate-200 ${
              collapsed ? "justify-center px-2" : ""
            }`}
            title="Quick jump (Ctrl+K)"
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">Quick search...</span>
                <Kbd>Ctrl K</Kbd>
              </>
            )}
          </button>
          {renderLinks(collapsed)}
        </div>
        {renderFooter(collapsed)}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-xl dark:border-white/10 dark:bg-[#101325]/90 lg:hidden">
        <Brand />
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setCommandOpen(true)}
            aria-label="Quick search"
            className="cursor-pointer rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <Search className="h-5 w-5" />
          </button>
          <button
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="cursor-pointer rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
          >
            {theme === "dark" ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5" />}
          </button>
          <button
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="cursor-pointer rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-0 flex h-full w-72 flex-col justify-between overflow-y-auto bg-white p-5 shadow-2xl dark:bg-[#101325]">
            <div>
              <div className="flex items-center justify-between">
                <Brand />
                <button
                  onClick={() => setOpen(false)}
                  aria-label="Close menu"
                  className="cursor-pointer rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderLinks(false)}
            </div>
            {renderFooter(false)}
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
