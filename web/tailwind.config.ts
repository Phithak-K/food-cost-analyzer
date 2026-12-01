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
        sans: ["var(--font-prompt)", "Prompt", "Noto Sans Thai", "sans-serif"],
      },
      colors: {
        canvas: "#0B0F19",
        elevated: "#0F172A",
        surface: "#111827",
        muted: "#1E293B",
        brand: {
          DEFAULT: "#10B981",
          neon: "#00F5A0",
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
        glow: "0 0 24px -4px rgba(16, 185, 129, 0.28)",
        "glow-amber": "0 0 24px -4px rgba(245, 158, 11, 0.25)",
        "glow-rose": "0 0 24px -4px rgba(244, 63, 94, 0.28)",
        "glow-purple": "0 0 24px -4px rgba(139, 92, 246, 0.28)",
        "glow-sky": "0 0 24px -4px rgba(56, 189, 248, 0.28)",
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
      },
      animation: {
        shake: "shake 0.35s ease-in-out",
        "fade-in-up": "fade-in-up 0.25s ease-out forwards",
      },
    },
  },
  plugins: [],
};

export default config;
