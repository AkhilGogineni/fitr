"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { staggerContainer, listItem } from "@/lib/motion";

/**
 * A staggered entrance wrapper for lists.
 *
 * Use this around `<ul>` in server components to get Motion-powered
 * staggered entrance animations. Each direct child `<li>` gets a
 * staggered fade-up entrance.
 *
 * Reduced motion: instant opacity, no transform.
 */
export function Stagger({
  children,
  className = "",
  as: Tag = "ul",
}: {
  children: ReactNode;
  className?: string;
  as?: "ul" | "ol" | "div";
}) {
  const reduce = useReducedMotion();

  if (Tag === "ol") {
    return (
      <motion.ol
        variants={staggerContainer(0)}
        initial={reduce ? "visible" : "hidden"}
        animate="visible"
        className={className}
      >
        {children}
      </motion.ol>
    );
  }

  if (Tag === "div") {
    return (
      <motion.div
        variants={staggerContainer(0)}
        initial={reduce ? "visible" : "hidden"}
        animate="visible"
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.ul
      variants={staggerContainer(0)}
      initial={reduce ? "visible" : "hidden"}
      animate="visible"
      className={className}
    >
      {children}
    </motion.ul>
  );
}

/**
 * A single item in a Stagger list. Wrap each `<li>` content with this
 * to get the staggered entrance animation.
 *
 * For server components: use `className` to style, children for content.
 */
export function StaggerItem({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.li
      variants={listItem}
      className={className}
    >
      {children}
    </motion.li>
  );
}
