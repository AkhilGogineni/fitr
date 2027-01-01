"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

import { CheckIcon, XIcon } from "@/components/icons";
import type { SilhouetteRatios } from "@/lib/garment-shell/silhouette";

/**
 * Marking a garment's shoulders and hem by hand.
 *
 * The automatic measurement in `lib/garment-shell/silhouette.ts` reads a row
 * profile off the cutout's alpha, and for most photos that's the end of it. But
 * a handful of failures are invisible from an alpha channel *in principle*, not
 * just in this implementation — a folded flat-lay stacks the hem into the same
 * scanlines as the shoulders, and nothing recovers the two from each other. A
 * garment shot at an angle is worse, because it produces a plausible number
 * with nothing anywhere to say it's wrong.
 *
 * So the automatic pass refuses to guess on those, and this is where they land.
 * Same bargain the auto-tagger already makes through `needs_review`: a fast
 * machine guess, a cheap human confirmation, and never a silent claim of
 * knowing something it doesn't.
 *
 * Three handles, because three is all the placement maths needs — where the
 * shoulders sit, where the hem falls, and how wide the garment is between the
 * shoulder seams. Everything else is derived.
 *
 * Nothing here reads pixels. The image is served from R2, which is a different
 * origin, and touching its bytes would need CORS on the bucket; `naturalWidth`
 * and `naturalHeight` come back cross-origin without it, and they are the only
 * two numbers required to turn a dragged handle into a ratio.
 */

type Handle = "shoulder" | "hem" | "width";

/** Where the contained image actually sits inside its padded square. */
type Frame = { x: number; y: number; w: number; h: number };

export function SilhouetteEditor({
  imageUrl,
  initial,
  onCommit,
  onCancel,
}: {
  imageUrl: string;
  initial?: SilhouetteRatios | null;
  onCommit: (ratios: SilhouetteRatios) => void;
  onCancel: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [drag, setDrag] = useState<Handle | null>(null);

  // Fractions of the *image*, not of the box — so they survive a resize.
  const [shoulderY, setShoulderY] = useState(0.08);
  const [hemY, setHemY] = useState(0.92);
  const [halfWidth, setHalfWidth] = useState(0.34);

  /**
   * `object-contain` letterboxes, so the image's own rectangle is smaller than
   * the element it lives in and offset inside it. Handles have to be positioned
   * against that rectangle, otherwise dragging to the garment's hem lands the
   * marker somewhere in the empty band beside it.
   */
  const measure = useCallback(() => {
    const box = boxRef.current;
    const img = imgRef.current;
    if (!box || !img || !img.naturalWidth || !img.naturalHeight) return;

    const rect = box.getBoundingClientRect();
    const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    setFrame({ x: (rect.width - w) / 2, y: (rect.height - h) / 2, w, h });
  }, []);

  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (boxRef.current) observer.observe(boxRef.current);
    return () => observer.disconnect();
  }, [measure]);

  const onPointerDown = (handle: Handle) => (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    // Capture so a fast drag that leaves the little handle doesn't strand it,
    // the same reason the outfit canvas captures.
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag(handle);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!drag || !frame || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const fx = (event.clientX - rect.left - frame.x) / frame.w;
    const fy = (event.clientY - rect.top - frame.y) / frame.h;

    if (drag === "shoulder") setShoulderY(clamp(fy, 0, hemY - 0.04));
    else if (drag === "hem") setHemY(clamp(fy, shoulderY + 0.04, 1));
    else setHalfWidth(clamp(Math.abs(fx - 0.5), 0.04, 0.5));
  };

  const endDrag = (event: React.PointerEvent) => {
    if (drag) event.currentTarget.releasePointerCapture?.(event.pointerId);
    setDrag(null);
  };

  const commit = () => {
    const img = imgRef.current;
    if (!img?.naturalWidth) return;

    const shoulderPx = 2 * halfWidth * img.naturalWidth;
    const heightPx = (hemY - shoulderY) * img.naturalHeight;
    if (shoulderPx < 1 || heightPx < 1) return;

    onCommit({
      lengthRatio: round(heightPx / shoulderPx),
      // A tight cutout's full width is its widest span, so this is the reach of
      // the sleeves past the shoulder seams without measuring anything further.
      sleeveRatio: round(img.naturalWidth / shoulderPx),
      // Neither of these is markable with three handles, and neither feeds the
      // placement maths — the automatic reading is kept where there was one.
      waistRatio: initial?.waistRatio ?? 1,
      hemRatio: initial?.hemRatio ?? 1,
      profile: initial?.profile ?? [],
      // A person drew these lines, which is a better source than the sweep that
      // declined to.
      confidence: 1,
      warnings: [],
    });
  };

  const px = (v: number) => `${v}px`;

  return (
    <div
      ref={boxRef}
      className="absolute inset-0 touch-none"
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={imageUrl}
        alt=""
        onLoad={measure}
        className="size-full object-contain p-3"
      />

      {frame ? (
        <>
          <Rule
            label="Shoulders"
            top={frame.y + shoulderY * frame.h}
            left={frame.x}
            width={frame.w}
            active={drag === "shoulder"}
            onPointerDown={onPointerDown("shoulder")}
          />
          <Rule
            label="Hem"
            top={frame.y + hemY * frame.h}
            left={frame.x}
            width={frame.w}
            active={drag === "hem"}
            onPointerDown={onPointerDown("hem")}
          />

          {/* The shoulder span, drawn as a pair of uprights the user drags apart. */}
          {[-1, 1].map((side) => (
            <div
              key={side}
              onPointerDown={onPointerDown("width")}
              className={`absolute w-3 cursor-ew-resize touch-none border-l-2 ${
                drag === "width" ? "border-copper" : "border-copper/60"
              }`}
              style={{
                left: px(frame.x + (0.5 + side * halfWidth) * frame.w),
                top: px(frame.y + shoulderY * frame.h),
                height: px((hemY - shoulderY) * frame.h),
              }}
            />
          ))}
        </>
      ) : null}

      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
        <span className="rounded-full bg-surface/90 px-2 py-1 font-mono text-[0.625rem] uppercase tracking-wide text-ink-muted">
          Drag to the shoulders and hem
        </span>
        <span className="flex gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            title="Discard"
            className="rounded-full bg-surface/90 p-1.5 text-ink-muted transition-colors hover:text-ink"
          >
            <XIcon className="size-3.5" label="Discard" />
          </button>
          <button
            type="button"
            onClick={commit}
            title="Save these marks"
            className="rounded-full bg-copper p-1.5 text-[#f5efdf] transition-opacity hover:opacity-90"
          >
            <CheckIcon className="size-3.5" label="Save these marks" />
          </button>
        </span>
      </div>
    </div>
  );
}

function Rule({
  label,
  top,
  left,
  width,
  active,
  onPointerDown,
}: {
  label: string;
  top: number;
  left: number;
  width: number;
  active: boolean;
  onPointerDown: (event: React.PointerEvent) => void;
}) {
  return (
    <div
      onPointerDown={onPointerDown}
      className="absolute flex cursor-ns-resize touch-none items-center"
      style={{ top: `${top - 8}px`, left: `${left}px`, width: `${width}px`, height: "16px" }}
    >
      <span
        className={`h-0.5 w-full ${active ? "bg-copper" : "bg-copper/60"}`}
        style={{ boxShadow: "0 0 0 1px rgba(245,239,223,0.5)" }}
      />
      <span className="absolute -top-1 left-1 font-mono text-[0.5625rem] uppercase tracking-wide text-copper">
        {label}
      </span>
    </div>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function round(value: number) {
  return Math.round(value * 1000) / 1000;
}
