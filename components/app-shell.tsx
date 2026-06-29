"use client";

import { usePathname } from "next/navigation";
import { Logo, ThemeToggle } from "@/components/site";

const REGION = process.env.NEXT_PUBLIC_REGION_LABEL ?? "local";

const NAV = [
  {
    group: "Workspace",
    items: [
      { href: "/app", label: "Overview", icon: "▦", exact: true },
      { href: "/app/integrity", label: "Integrity", icon: "◷" },
      { href: "/app/seats", label: "Seat map", icon: "▤" },
      { href: "/app/console", label: "Console", icon: "⚙" },
    ],
  },
  {
    group: "Buyer-facing",
    items: [
      { href: "/demo", label: "Storefront", icon: "◇", ext: true },
      { href: "/docs", label: "API docs", icon: "◆", ext: true },
    ],
  },
];

const TITLES: Record<string, { title: string; crumb: string }> = {
  "/app": { title: "Overview", crumb: "tessera / workspace" },
  "/app/integrity": { title: "Integrity", crumb: "tessera / workspace / integrity" },
  "/app/seats": { title: "Seat map", crumb: "tessera / workspace / seats" },
  "/app/console": { title: "Console", crumb: "tessera / workspace / console" },
};

const QUICK = [
  { href: "/app/integrity", icon: "◷", label: "Run two-region race", sig: true },
  { href: "/app/seats", icon: "▤", label: "Claim a seat" },
  { href: "/demo", icon: "◇", label: "Storefront" },
  { href: "/docs#sdk", icon: "◆", label: "SDK reference" },
];

export function AppSidebar() {
  const path = usePathname();
  const isActive = (href: string, exact?: boolean) =>
    exact ? path === href : path === href || path.startsWith(href + "/");

  return (
    <aside className="app-side">
      <a className="brand" href="/" aria-label="Tessera home">
        <Logo />
        <span>Tess<span className="gradient-text">era</span></span>
      </a>

      {NAV.map((g) => (
        <div key={g.group}>
          <div className="app-grp">{g.group}</div>
          {g.items.map((it) => {
            const ext = "ext" in it;
            const active = !ext && isActive(it.href, "exact" in it ? it.exact : false);
            return (
              <a
                key={it.href}
                href={it.href}
                className={`app-link ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <span className="i">{it.icon}</span>
                {it.label}
                {ext && <span className="ext">↗</span>}
              </a>
            );
          })}
        </div>
      ))}

      <div className="app-spacer" />
      <a className="app-link" href="/"><span className="i">←</span> Back to site</a>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 8px 4px" }}>
        <span className="pill live"><span className="dot" /> {REGION}</span>
        <div style={{ flex: 1 }} />
        <ThemeToggle />
      </div>
    </aside>
  );
}

export function AppTopbar() {
  const path = usePathname();
  const meta = TITLES[path] ?? { title: "Workspace", crumb: "tessera / workspace" };

  return (
    <>
      <div className="apptop">
        <div>
          <div className="title">{meta.title}</div>
          <div className="crumb mono">{meta.crumb}</div>
        </div>
        <div className="apptop-actions">
          <span className="cmdk"><span className="mono">⌘</span> K</span>
          <a className="btn ghost sm" href="/" target="_blank" rel="noreferrer">View site ↗</a>
        </div>
      </div>

      {/* accessory quick-actions */}
      <div className="app-acc">
        <span className="lbl">Quick actions</span>
        {QUICK.map((q) => (
          <a key={q.href} href={q.href} className={`qa ${q.sig ? "sig" : ""}`}>
            <span>{q.icon}</span>{q.label}
          </a>
        ))}
      </div>
    </>
  );
}
