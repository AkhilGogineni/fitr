import { PageTransition } from "@/components/page-transition";

/**
 * Re-mounts on every route change, so navigation gets one quiet breath of
 * continuity — the page settling onto the bench rather than snapping in.
 * Motion handles the spring; reduced-motion turns it to an instant crossfade.
 */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
