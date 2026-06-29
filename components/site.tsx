"use client";

import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";

const REGION = process.env.NEXT_PUBLIC_REGION_LABEL ?? "local";

/* ── Theme ─────────────────────────────────────────────────────────────── */
function useTheme() {
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  useEffect(() => {
    const saved = localStorage.getItem("tessera-theme") as "light" | "dark" | null;
    const os = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    const initial = saved ?? os;
    setTheme(initial);
    document.documentElement.setAttribute("data-theme", initial);
  }, []);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    const el = document.documentElement;
    el.classList.add("theme-switching");
    el.setAttribute("data-theme", next);
    void el.offsetHeight; // force an immediate, transition-free repaint
    // clear via setTimeout (reliable even when rAF is throttled in a hidden tab)
    setTimeout(() => el.classList.remove("theme-switching"), 0);
    setTheme(next);
    localStorage.setItem("tessera-theme", next);
  };
  return { theme, toggle };
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}
function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />
    </svg>
  );
}

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  if (!theme) return <div style={{ width: 36, height: 36 }} aria-hidden />;
  return (
    <button
      className="theme-toggle"
      onClick={toggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
    >
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

/** Tessera mark — a tessellation with exactly one claimed tile. Adapts to theme. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="tg" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5560ff" />
          <stop offset="1" stopColor="#7b5bff" />
        </linearGradient>
      </defs>
      <rect x="1.25" y="1.25" width="29.5" height="29.5" rx="8.5" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1.5" />
      <rect x="6" y="6" width="8.5" height="8.5" rx="2.5" fill="currentColor" fillOpacity="0.13" />
      <rect x="17.5" y="6" width="8.5" height="8.5" rx="2.5" fill="url(#tg)" />
      <rect x="23.5" y="6.6" width="2.2" height="2.2" rx="1" fill="#c6f24e" />
      <rect x="6" y="17.5" width="8.5" height="8.5" rx="2.5" fill="currentColor" fillOpacity="0.13" />
      <rect x="17.5" y="17.5" width="8.5" height="8.5" rx="2.5" fill="currentColor" fillOpacity="0.13" />
    </svg>
  );
}

/* ── Nav data ──────────────────────────────────────────────────────────── */
const PRIMARY = [
  { href: "/#showcase", label: "Platform" },
  { href: "/#features", label: "Features" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
  { href: "/demo", label: "Live demo" },
];

const QUICK = [
  { href: "/app/integrity", icon: "◷", label: "Integrity proof" },
  { href: "/app/seats", icon: "▦", label: "Seat map" },
  { href: "/docs#sdk", icon: "◆", label: "TypeScript SDK" },
  { href: "/docs#webhooks", icon: "↯", label: "Webhooks" },
];

export function SiteNav() {
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (path.startsWith("/app")) return null;

  const isActive = (href: string) => href === path || (href !== "/" && path === href);

  return (
    <div className="nav-wrap">
      {/* primary menu bar */}
      <header className={`nav ${scrolled ? "scrolled" : ""}`}>
        <div className="container nav-inner">
          <a className="brand" href="/" aria-label="Tessera home">
            <Logo />
            <span>Tess<span className="gradient-text">era</span></span>
          </a>

          <nav className="nav-links" aria-label="Primary">
            {PRIMARY.map((l) => (
              <a key={l.href} href={l.href} className={`nav-link ${isActive(l.href) ? "active" : ""}`}>
                {l.label}
              </a>
            ))}
          </nav>

          <div className="nav-right">
            <ThemeToggle />
            <a className="btn sm" href="/app">Open dashboard →</a>
            <button
              className="menu-btn"
              aria-label="Toggle menu"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M3 6h18M3 12h18M3 18h18" />}
              </svg>
            </button>
          </div>
        </div>

        {/* mobile menu */}
        <div className={`container mobile-menu ${open ? "open" : ""}`}>
          {PRIMARY.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</a>
          ))}
          {QUICK.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.icon} {l.label}</a>
          ))}
        </div>
      </header>
    </div>
  );
}

/* ── Footer ────────────────────────────────────────────────────────────── */
const FOOTER = {
  Product: [
    { href: "/demo", label: "Live demo" },
    { href: "/app", label: "Dashboard" },
    { href: "/app/seats", label: "Seat map" },
    { href: "/app/integrity", label: "Integrity check" },
    { href: "/app/console", label: "Console" },
  ],
  Developers: [
    { href: "/docs", label: "API reference" },
    { href: "/docs#sdk", label: "TypeScript SDK" },
    { href: "/docs#webhooks", label: "Webhooks" },
    { href: "/docs#idempotency", label: "Idempotency" },
  ],
  "Built with": [
    { href: "https://aws.amazon.com/rds/aurora/dsql/", label: "Aurora DSQL" },
    { href: "https://vercel.com", label: "Vercel" },
    { href: "https://v0.dev", label: "v0 by Vercel" },
    { href: "https://nextjs.org", label: "Next.js 15" },
  ],
};

export function SiteFooter() {
  const path = usePathname();
  if (path.startsWith("/app")) return null;

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <a className="brand" href="/" style={{ marginBottom: 14, display: "inline-flex" }}>
              <Logo size={24} />
              <span style={{ fontSize: 16 }}>Tess<span className="gradient-text">era</span></span>
            </a>
            <p style={{ margin: "12px 0 0", maxWidth: 250, lineHeight: 1.62, color: "var(--text-3)", fontSize: 13.5 }}>
              The oversell-proof reservation engine. Every unit sold exactly once — on Amazon Aurora DSQL
              active-active consistency.
            </p>
            <div style={{ marginTop: 18, display: "flex", gap: 10 }}>
              <span className="badge neutral">H0 Hackathon</span>
              <span className="badge signal">Aurora DSQL</span>
            </div>
          </div>

          {Object.entries(FOOTER).map(([group, links]) => (
            <div className="footer-col" key={group}>
              <h5>{group}</h5>
              <ul>
                {links.map((l) => (
                  <li key={l.href}><a href={l.href}>{l.label}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="footer-bottom">
          <span><b style={{ color: "var(--text-2)" }}>Tessera</b> — every unit sold exactly once. Aurora DSQL × Vercel · region <span className="mono">{REGION}</span></span>
          <span>Built for <a href="https://hack.vercel.app">#H0Hackathon</a> — June 29, 2026</span>
        </div>
      </div>
    </footer>
  );
}
