"use client";

import { useEffect, useRef, useState } from "react";

/** Smoothly tweens to its target value whenever it changes. */
export function AnimatedNumber({ value, className }: { value: number | undefined; className?: string }) {
  const [display, setDisplay] = useState(value ?? 0);
  const fromRef = useRef(value ?? 0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (value == null) return;
    const from = fromRef.current;
    const to = value;
    if (from === to) return;
    const start = performance.now();
    const dur = 450;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
      else fromRef.current = to;
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [value]);

  return <span className={className}>{value == null ? "—" : display.toLocaleString()}</span>;
}

export function Stat({
  k,
  value,
  tone,
}: {
  k: string;
  value: number | undefined;
  tone?: "ok" | "alert";
}) {
  return (
    <div className={`stat ${tone ?? ""}`}>
      <div className="k">{k}</div>
      <div className="v">
        <AnimatedNumber value={value} />
      </div>
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="btn ghost sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch {
          /* clipboard may be unavailable */
        }
      }}
    >
      {copied ? "✓ Copied" : label}
    </button>
  );
}
