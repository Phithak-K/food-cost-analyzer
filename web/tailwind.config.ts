import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Plus Jakarta Sans",
          "Prompt",
          "Noto Sans Thai",
          "system-ui",
          "sans-serif",
        ],
      },
      colors: {
        canvas: "#060010",
        elevated: "#0B0518",
        surface: "#0F0920",
        muted: "#1A1133",
        violetGlow: "#5227FF",
        lavender: "#B19EEF",
        brand: {
          DEFAULT: "#8B5CF6",
          neon: "#00F5A0",
          violet: "#5227FF",
          lavender: "#B19EEF",
          dark: "#059669",
        },
        quadrant: {
          star: "#10B981",
          plowhorse: "#F59E0B",
          puzzle: "#8B5CF6",
          dog: "#F43F5E",
        },
      },
      boxShadow: {
        glow: "0 0 28px -4px rgba(139, 92, 246, 0.36)",
        "glow-mint": "0 0 26px -4px rgba(0, 245, 160, 0.30)",
        "glow-amber": "0 0 24px -4px rgba(245, 158, 11, 0.28)",
        "glow-rose": "0 0 24px -4px rgba(244, 63, 94, 0.30)",
        "glow-purple": "0 0 32px -4px rgba(82, 39, 255, 0.42)",
        "glow-sky": "0 0 24px -4px rgba(56, 189, 248, 0.30)",
      },
      keyframes: {
        shake: {
          "0%, 100%": { transform: "translateX(0)" },
          "20%, 60%": { transform: "translateX(-8px)" },
          "40%, 80%": { transform: "translateX(8px)" },
        },
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "aurora-slow": {
          "0%, 100%": { transform: "translate3d(0, 0, 0) scale(1)" },
          "33%": { transform: "translate3d(35px, -18px, 0) scale(1.06)" },
          "66%": { transform: "translate3d(-25px, 14px, 0) scale(0.96)" },
        },
        "aurora-drift": {
          "0%, 100%": { transform: "translate3d(0, 0, 0) scale(1)" },
          "50%": { transform: "translate3d(-40px, 24px, 0) scale(1.08)" },
        },
        "shiny-sweep": {
          "0%": { backgroundPosition: "180% 0%" },
          "100%": { backgroundPosition: "-80% 0%" },
        },
        "star-spin": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
      },
      animation: {
        shake: "shake 0.35s ease-in-out",
        "fade-in-up": "fade-in-up 0.28s ease-out forwards",
        "aurora-slow": "aurora-slow 16s ease-in-out infinite",
        "aurora-drift": "aurora-drift 20s ease-in-out infinite",
        "shiny-sweep": "shiny-sweep 4.5s linear infinite",
        "star-spin": "star-spin 5s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
