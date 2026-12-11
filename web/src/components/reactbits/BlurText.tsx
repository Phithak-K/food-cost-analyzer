"use client";

import React, { useEffect, useState } from "react";

interface BlurTextProps {
  text: string;
  delay?: number;
  className?: string;
  as?: "h1" | "h2" | "h3" | "p" | "span";
}

/**
 * React Bits-style BlurText reveal — smoothly resolves each token from Gaussian blur to crisp focus.
 */
export function BlurText({
  text,
  delay = 45,
  className = "",
  as: Tag = "h1",
}: BlurTextProps) {
  const [mounted, setMounted] = useState(false);
  const words = text.split(" ");

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <Tag className={className}>
      {words.map((word, idx) => (
        <span
          key={`${word}_${idx}`}
          className="inline-block transition-[transform,filter,opacity] duration-500 ease-out"
          style={{
            transitionDelay: `${idx * delay}ms`,
            opacity: mounted ? 1 : 0,
            filter: mounted ? "none" : "blur(8px)",
            transform: mounted ? "translateY(0px)" : "translateY(8px)",
            marginRight: idx < words.length - 1 ? "0.28em" : undefined,
          }}
        >
          {word}
        </span>
      ))}
    </Tag>
  );
}
