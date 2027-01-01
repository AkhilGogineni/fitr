"use client";

import { useReducedMotion } from "motion/react";
import type { Variants } from "motion/react";

/**
 * Shared animation tokens — the single source of truth for every curve,
 * duration, and spring in the app. Follows the animate skill's rules:
 *
 * - ease-out for entrances/exits
 * - ease-in-out for on-screen movement
 * - Springs for gesture-driven and interruptible motion
 * - Transform + opacity only (GPU-composited)
 * - Never scale(0) — always scale(0.95) + opacity: 0
 */

/* ── Easing curves (matching globals.css custom properties) ── */

export const easeOut = [0.23, 1, 0.32, 1] as const;
export const easeInOut = [0.77, 0, 0.175, 1] as const;

/* ── Durations (ms) ── */

export const DUR = {
  /** Button press feedback */
  press: 100,
  /** Tooltips, small popovers */
  quick: 175,
  /** Dropdowns, selects, pills */
  fast: 200,
  /** Modals, route transitions */
  normal: 280,
  /** Marketing / decorative */
  slow: 400,
} as const;

/* ── Springs ── */

/** Critically damped — no overshoot. Default for UI elements. */
export const springSnap = { type: "spring" as const, duration: 0.4, bounce: 0 };

/** Under-damped — slight bounce. For momentum / gesture-driven elements. */
export const springBounce = {
  type: "spring" as const,
  duration: 0.5,
  bounce: 0.15,
};

/* ── Stagger ── */

/** Per-item stagger delay for list entrances (ms). */
export const STAGGER = 40;

/** Cap the total stagger so huge lists don't take forever to appear (ms). */
export const staggerCap = (count: number, delay = STAGGER, cap = 400) =>
  Math.min(count * delay, cap);

/* ── Variants ── */

/** Individual card/item entrance — rises from below with a blur resolve. */
export const cardEntrance: Variants = {
  hidden: {
    opacity: 0,
    transform: "translateY(10px) scale(0.97)",
    filter: "blur(4px)",
  },
  visible: {
    opacity: 1,
    transform: "translateY(0px) scale(1)",
    filter: "blur(0px)",
  },
};

/** Page-level entrance — quieter than a card, just a breath of continuity. */
export const pageEntrance: Variants = {
  hidden: { opacity: 0, transform: "translateY(6px)" },
  visible: { opacity: 1, transform: "translateY(0px)" },
  exit: { opacity: 0, transform: "translateY(-4px)" },
};

/** The login hang-tag — drops in with a gentle swing feel. */
export const tagEntrance: Variants = {
  hidden: {
    opacity: 0,
    transform: "translateY(-16px) scale(0.96)",
    filter: "blur(6px)",
  },
  visible: {
    opacity: 1,
    transform: "translateY(0px) scale(1)",
    filter: "blur(0px)",
  },
};

/** Container variant — the parent that staggers its children. */
export const staggerContainer = (count: number, delay = STAGGER): Variants => ({
  hidden: {},
  visible: {
    transition: {
      staggerChildren: delay / 1000,
      delayChildren: 0,
    },
  },
});

/** List item variant — used inside staggerContainer. */
export const listItem: Variants = {
  hidden: {
    opacity: 0,
    transform: "translateY(8px)",
  },
  visible: {
    opacity: 1,
    transform: "translateY(0px)",
    transition: { duration: 0.3, ease: easeOut },
  },
};

/* ── Reduced motion helper ── */

/**
 * Returns the appropriate "off" state when reduced motion is preferred.
 * Use in motion components: `animate={reduce ? "visible" : "hidden"}` etc.
 */
export function useMotionConfig() {
  const reduce = useReducedMotion();
  return { reduce: !!reduce };
}
