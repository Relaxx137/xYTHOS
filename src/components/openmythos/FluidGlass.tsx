"use client";

import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

// Core fluid-glass primitive — Apple Liquid Glass inspired:
// - layered translucency (backdrop-blur + saturate + brightness)
// - specular sheen (top-left highlight via ::before)
// - edge refraction (bottom-right cool glow via ::after)
// - inset highlight border, soft outer shadow
//
// Variants:
//   default — large surface (orb panels, scene containers)
//   tight   — small cards (tool cards, thought blocks)
//   pill    — chips/badges

interface FluidGlassProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "tight" | "pill";
  glow?: "cyan" | "violet" | "pink" | "none";
  as?: "div" | "section" | "article" | "aside";
}

export const FluidGlass = forwardRef<HTMLDivElement, FluidGlassProps>(
  ({ variant = "default", glow = "none", className, children, ...rest }, ref) => {
    const base =
      variant === "default"
        ? "om-glass"
        : variant === "tight"
          ? "om-glass-tight"
          : "om-glass-pill";
    const glowCls =
      glow === "cyan" ? "om-glow-cyan"
      : glow === "violet" ? "om-glow-violet"
      : glow === "pink" ? "om-glow-pink"
      : "";
    return (
      <div ref={ref} className={cn(base, glowCls, className)} {...rest}>
        {children}
      </div>
    );
  },
);
FluidGlass.displayName = "FluidGlass";

// Decorative iridescent ring — used around the voice orb.
export function IridescentRing({
  className,
  size = "100%",
}: {
  className?: string;
  size?: string | number;
}) {
  return (
    <div
      className={cn("om-iridescent-ring rounded-full", className)}
      style={{
        width: size,
        height: size,
        filter: "blur(0.5px)",
        opacity: 0.55,
        maskImage: "radial-gradient(circle, transparent 60%, black 61%, black 68%, transparent 70%)",
        WebkitMaskImage: "radial-gradient(circle, transparent 60%, black 61%, black 68%, transparent 70%)",
      }}
    />
  );
}
