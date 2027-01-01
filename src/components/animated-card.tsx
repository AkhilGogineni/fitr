"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { cardEntrance, DUR, easeOut } from "@/lib/motion";

/**
 * A card wrapper that enters with Motion's staggered rise and responds
 * to hover/tap with spring physics.
 *
 * Replaces the CSS `animate-rise` pattern on interactive cards. Static
 * cards can keep the CSS animation — this is for elements where the
 * press/hover feedback matters.
 *
 * Follows the animate skill's rules:
 * - transform + opacity only (GPU-composited)
 * - Never scale(0) — starts from scale(0.97)
 * - Reduced motion strips transform, keeps opacity
 */
export function AnimatedCard({
  children,
  className = "",
  delay = 0,
  interactive = true,
}: {
  children: ReactNode;
  className?: string;
  /** Stagger delay in seconds (not ms). */
  delay?: number;
  /** Set false for read-only cards that shouldn't scale on press. */
  interactive?: boolean;
}) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      variants={cardEntrance}
      initial={reduce ? "visible" : "hidden"}
      animate="visible"
      transition={
        reduce
          ? { duration: 0.01 }
          : {
              duration: DUR.normal / 1000,
              delay,
              ease: easeOut,
            }
      }
      whileHover={
        interactive && !reduce
          ? {
              transform: "translateY(-2px) scale(1.01)",
              transition: { duration: DUR.fast / 1000, ease: easeOut },
            }
          : undefined
      }
      whileTap={
        interactive && !reduce
          ? {
              transform: "scale(0.98)",
              transition: { duration: DUR.press / 1000, ease: easeOut },
            }
          : undefined
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}
