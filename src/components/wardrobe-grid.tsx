"use client";

import { motion, useReducedMotion } from "motion/react";
import type { Category } from "@/lib/garments";
import { CATEGORY_LABELS, formatPrice } from "@/lib/garments";
import type { SilhouetteRatios } from "@/lib/garment-shell/silhouette";
import { publicUrlFor } from "@/lib/r2-client";
import {
  staggerContainer,
  listItem,
  DUR,
  easeOut,
} from "@/lib/motion";

type WardrobeItem = {
  id: string;
  category: string;
  subcategory: string | null;
  brand: string | null;
  colors: string[];
  image_cutout_key: string;
  image_cutout_back_key: string | null;
  silhouette_ratios: SilhouetteRatios | null;
  purchase_price_cents: number | null;
  needs_review: boolean;
};

export function WardrobeGrid({
  items,
  className = "",
}: {
  items: WardrobeItem[];
  className?: string;
}) {
  const reduce = useReducedMotion();

  return (
    <div className={className}>
      <motion.ul
          variants={staggerContainer(items.length)}
          initial={reduce ? "visible" : "hidden"}
          animate="visible"
          className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
        >
          {items.map((item) => (
            <motion.li
              key={item.id}
              variants={listItem}
              whileHover={
                reduce
                  ? undefined
                  : {
                      transform: "translateY(-2px)",
                      transition: { duration: DUR.fast / 1000, ease: easeOut },
                    }
              }
              whileTap={
                reduce
                  ? undefined
                  : {
                      transform: "scale(0.98)",
                      transition: { duration: DUR.press / 1000 },
                    }
              }
              className="group rounded-card border border-line bg-surface p-3 shadow-card transition-[box-shadow,border-color] duration-200 hover:border-line-strong hover:shadow-lift"
            >
              <div className="relative aspect-square overflow-hidden rounded bg-surface-sunk">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={publicUrlFor(item.image_cutout_key)}
                  alt={
                    item.subcategory ??
                    CATEGORY_LABELS[item.category as Category]
                  }
                  loading="lazy"
                  className="size-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.03]"
                />
                {item.needs_review ? (
                  <span className="absolute left-2 top-2 rounded-full bg-copper px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-wide text-[#f5efdf]">
                    Needs a look
                  </span>
                ) : null}
              </div>

              <p className="mt-2.5 truncate text-sm">
                {item.brand ??
                  item.subcategory ??
                  CATEGORY_LABELS[item.category as Category]}
              </p>
              <p className="label nums mt-0.5 truncate">
                {item.subcategory && item.brand
                  ? item.subcategory
                  : CATEGORY_LABELS[item.category as Category]}
                {item.purchase_price_cents
                  ? ` · ${formatPrice(item.purchase_price_cents, null)}`
                  : ""}
              </p>
            </motion.li>
          ))}
      </motion.ul>

    </div>
  );
}