"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { pageEntrance, DUR, easeOut } from "@/lib/motion";

/**
 * Route transition wrapper — one quiet breath of continuity between screens.
 *
 * The page settles onto the bench rather than snapping in. Uses Motion's
 * spring for a more organic feel than the old CSS ease-out, while staying
 * under 300ms so navigation never feels sluggish.
 *
 * Reduced motion: instant opacity crossfade, no transform.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      initial={reduce ? false : "hidden"}
      animate="visible"
      variants={pageEntrance}
      transition={
        reduce
          ? { duration: 0.01 }
          : {
              duration: DUR.normal / 1000,
              ease: easeOut,
            }
      }
    >
      {children}
    </motion.div>
  );
}
