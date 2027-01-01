"use client";

import { motion, useReducedMotion } from "motion/react";
import { LoginForm } from "./login-form";
import { tagEntrance, springSnap } from "@/lib/motion";

/**
 * The login hang-tag card — enters with a gentle drop-in,
 * like a tag being hung on the rail.
 *
 * Reduced motion: instant appearance, no transform.
 */
export function LoginCard({ next }: { next: string }) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      initial={reduce ? false : "hidden"}
      animate="visible"
      variants={tagEntrance}
      transition={
        reduce
          ? { duration: 0.01 }
          : {
              ...springSnap,
              delay: 0.1,
            }
      }
      className="relative rounded-card border border-line bg-surface p-7 pt-9 shadow-lift"
    >
      {/* Punched and strung: the eyelet sits on the card's shoulder, the
          cord runs off toward the rail it hangs from. */}
      <svg
        aria-hidden
        viewBox="0 0 120 64"
        className="absolute -top-14 left-8 h-14 w-[7.5rem] text-line-strong"
        fill="none"
      >
        <path
          d="M112 0C88 30 52 50 23 61"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span aria-hidden className="eyelet absolute left-11 top-2.5" />

      <header>
        <h1 className="display text-4xl">fitr</h1>
        <p className="mt-2 font-mono text-xs leading-relaxed text-ink-muted">
          YOUR WARDROBE,
          <br />
          AND WHAT BELONGS IN IT NEXT.
        </p>
      </header>

      <div className="stitch mt-5" />

      <div className="mt-5">
        <LoginForm next={next} />
      </div>
    </motion.div>
  );
}
