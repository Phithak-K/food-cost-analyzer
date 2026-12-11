"use client";

import React, { useEffect, useRef } from "react";

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  spotlightColor?: string;
  borderGlowColor?: string;
  interactive?: boolean;
}

/**
 * React Bits-style Magic Bento SpotlightCard (Zero-Re-render 60fps Edition).
 * Updates cursor coordinates via CSS custom properties (--mx, --my, --spot-o)
 * throttled to requestAnimationFrame, so nested charts/tables never re-render on hover.
 */
export function SpotlightCard({
  children,
  className = "",
  spotlightColor = "rgba(139, 92, 246, 0.22)",
  borderGlowColor = "rgba(177, 158, 239, 0.42)",
  interactive = true,
  onMouseMove,
  onMouseEnter,
  onMouseLeave,
  ...rest
}: SpotlightCardProps) {
  const divRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const pointerRef = useRef<{ x: number; y: number }>({ x: -999, y: -999 });

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactive && divRef.current) {
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = 0;
          const el = divRef.current;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          const x = pointerRef.current.x - rect.left;
          const y = pointerRef.current.y - rect.top;
          el.style.setProperty("--mx", `${x.toFixed(1)}px`);
          el.style.setProperty("--my", `${y.toFixed(1)}px`);
        });
      }
    }
    onMouseMove?.(e);
  };

  const handleMouseEnter = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactive && divRef.current) {
      const rect = divRef.current.getBoundingClientRect();
      divRef.current.style.setProperty(
        "--mx",
        `${(e.clientX - rect.left).toFixed(1)}px`
      );
      divRef.current.style.setProperty(
        "--my",
        `${(e.clientY - rect.top).toFixed(1)}px`
      );
      divRef.current.style.setProperty("--spot-o", "1");
    }
    onMouseEnter?.(e);
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (interactive && divRef.current) {
      divRef.current.style.setProperty("--spot-o", "0");
    }
    onMouseLeave?.(e);
  };

  return (
    <div
      ref={divRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`rb-spotlight-card relative overflow-hidden rounded-2xl [contain:layout_paint] bg-gradient-to-b from-[#161626]/95 to-[#0E0E1A]/98 border border-slate-700/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-[border-color,transform,box-shadow] duration-200 ${className}`}
      {...rest}
    >
      {/* Cursor-tracking interior radial spotlight (CSS var driven, 0 React re-renders) */}
      {interactive && (
        <div
          aria-hidden="true"
          className="rb-spotlight-glow pointer-events-none absolute -inset-px rounded-2xl transition-opacity duration-300"
          style={{
            opacity: "var(--spot-o, 0)",
            background: `radial-gradient(400px circle at var(--mx, -999px) var(--my, -999px), ${spotlightColor}, transparent 68%)`,
          }}
        />
      )}

      {/* Subtle cursor-tracking edge rim light */}
      {interactive && (
        <div
          aria-hidden="true"
          className="rb-spotlight-glow pointer-events-none absolute inset-0 rounded-2xl transition-opacity duration-300"
          style={{
            opacity: "calc(var(--spot-o, 0) * 0.85)",
            padding: "1px",
            background: `radial-gradient(280px circle at var(--mx, -999px) var(--my, -999px), ${borderGlowColor}, transparent 65%)`,
            WebkitMask:
              "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
            WebkitMaskComposite: "xor",
            maskComposite: "exclude",
          }}
        />
      )}

      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
