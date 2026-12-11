"use client";

import React from "react";

interface ShinyTextProps {
  text: string;
  disabled?: boolean;
  speed?: number;
  className?: string;
}

/**
 * React Bits-style metallic ShinyText with sweeping specular light reflection.
 */
export function ShinyText({
  text,
  disabled = false,
  speed = 4.5,
  className = "",
}: ShinyTextProps) {
  return (
    <span
      className={`inline-block bg-clip-text text-transparent ${
        disabled ? "" : "animate-shiny-sweep"
      } ${className}`}
      style={{
        backgroundImage:
          "linear-gradient(120deg, rgba(226, 232, 240, 0.72) 38%, rgba(255, 255, 255, 1) 50%, rgba(177, 158, 239, 0.95) 56%, rgba(226, 232, 240, 0.72) 64%)",
        backgroundSize: "220% 100%",
        animationDuration: `${speed}s`,
      }}
    >
      {text}
    </span>
  );
}
