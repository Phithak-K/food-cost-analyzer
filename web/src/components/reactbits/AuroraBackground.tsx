"use client";

interface AuroraBackgroundProps {
  /** Intensity of the aurora waves: "hero" for login/TV (animated), "subtle" for app workspace (static, zero redraw cost) */
  variant?: "hero" | "subtle";
  className?: string;
}

/**
 * React Bits-inspired flowing Aurora / Color-Bends ambient backdrop.
 * Zero CSS filter:blur() — uses oversized smooth multi-stop radial gradients for
 * locked 60fps performance and minimal GPU fill-rate.
 * Workspace ("subtle") stays completely static to avoid continuous compositing overhead.
 */
export function AuroraBackground({
  variant = "subtle",
  className = "",
}: AuroraBackgroundProps) {
  const isHero = variant === "hero";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 overflow-hidden select-none z-0 [contain:strict] ${
        isHero ? "" : "rb-aurora-subtle"
      } ${className}`}
    >
      {/* Subtle React Bits micro dot-grid texture */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(rgba(177, 158, 239, 0.13) 1px, transparent 1px)",
          backgroundSize: "26px 26px",
          maskImage:
            "radial-gradient(ellipse 80% 70% at 50% 20%, #000 35%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 80% 70% at 50% 20%, #000 35%, transparent 100%)",
        }}
      />

      {/* Aurora Ribbon 1 — Electric Violet (#5227FF -> #8B5CF6) */}
      <div
        className={`absolute -top-64 left-[2%] rounded-full ${
          isHero
            ? "h-[680px] w-[1040px] animate-aurora-slow will-change-transform"
            : "h-[520px] w-[820px]"
        }`}
        style={{
          background: isHero
            ? "radial-gradient(ellipse at center, rgba(82, 39, 255, 0.34) 0%, rgba(139, 92, 246, 0.16) 36%, rgba(82, 39, 255, 0.04) 56%, transparent 72%)"
            : "radial-gradient(ellipse at center, rgba(82, 39, 255, 0.20) 0%, rgba(139, 92, 246, 0.09) 38%, transparent 70%)",
        }}
      />

      {/* Aurora Ribbon 2 — Cyber Mint / Emerald (#00F5A0 -> #0EA5E9) */}
      <div
        className={`absolute -top-48 right-[-4%] rounded-full ${
          isHero
            ? "h-[620px] w-[900px] animate-aurora-drift will-change-transform"
            : "h-[480px] w-[720px]"
        }`}
        style={{
          background: isHero
            ? "radial-gradient(ellipse at center, rgba(0, 245, 160, 0.24) 0%, rgba(14, 165, 233, 0.12) 38%, rgba(14, 165, 233, 0.03) 56%, transparent 72%)"
            : "radial-gradient(ellipse at center, rgba(0, 245, 160, 0.13) 0%, rgba(14, 165, 233, 0.06) 38%, transparent 70%)",
        }}
      />

      {/* Aurora Ribbon 3 — Soft Lavender / Violet Horizon Glow */}
      <div
        className={`absolute bottom-[-240px] left-[24%] rounded-full ${
          isHero
            ? "h-[580px] w-[920px] animate-aurora-slow will-change-transform"
            : "h-[440px] w-[740px]"
        }`}
        style={{
          background: isHero
            ? "radial-gradient(ellipse at center, rgba(177, 158, 239, 0.22) 0%, rgba(124, 58, 237, 0.10) 38%, transparent 72%)"
            : "radial-gradient(ellipse at center, rgba(177, 158, 239, 0.11) 0%, rgba(124, 58, 237, 0.05) 38%, transparent 70%)",
          ...(isHero ? { animationDelay: "-6s" } : {}),
        }}
      />

      {/* Top subtle specular horizon beam */}
      <div
        className="absolute inset-x-0 top-0 h-px"
        style={{
          background:
            "linear-gradient(90deg, transparent 5%, rgba(177,158,239,0.45) 35%, rgba(0,245,160,0.35) 65%, transparent 95%)",
        }}
      />
    </div>
  );
}
