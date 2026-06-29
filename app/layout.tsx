import type { Metadata } from "next";
import type { ReactNode } from "react";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { SiteNav, SiteFooter } from "@/components/site";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tessera — every unit sold exactly once",
  description:
    "The oversell-proof reservation engine. Built on Amazon Aurora DSQL multi-region strong consistency + Vercel.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        {/* Anti-flash: set data-theme before first paint */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('tessera-theme');var os=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-theme',t||os);}catch(e){}`,
          }}
        />
      </head>
      <body>
        <div className="shell">
          <SiteNav />
          <main style={{ flex: 1 }}>{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
