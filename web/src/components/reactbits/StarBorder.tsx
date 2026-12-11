"use client";

import React from "react";

interface StarBorderProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  color?: string;
  speed?: string;
  innerClassName?: string;
}

/**
 * React Bits-style StarBorder button — orbiting luminescent beam tracing a crisp obsidian pill border.
 */
export function StarBorder({
  children,
  className = "",
  innerClassName = "",
  color = "#B19EEF",
  speed = "5s",
  disabled,
  ...rest
}: StarBorderProps) {
  return (
    <button
      disabled={disabled}
      className={`group relative inline-flex overflow-hidden [contain:paint] rounded-xl p-[1.5px] transition-transform duration-200 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none ${className}`}
      {...rest}
    >
      {/* Rotating starlight conic border (GPU transform isolated via contain:paint) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-85%] animate-star-spin will-change-transform opacity-85 group-hover:opacity-100 transition-opacity"
        style={{
          animationDuration: speed,
          background: `conic-gradient(from 0deg, transparent 0deg, transparent 220deg, ${color} 280deg, #00F5A0 330deg, transparent 360deg)`,
        }}
      />
      {/* Inner obsidian button core */}
      <span
        className={`relative z-10 inline-flex w-full items-center justify-center gap-2 rounded-[10.5px] bg-[#0E081F] px-4 py-2 text-xs font-extrabold text-white transition-colors group-hover:bg-[#150E2E] ${innerClassName}`}
      >
        {children}
      </span>
    </button>
  );
}
