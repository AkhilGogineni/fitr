import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

/**
 * Next.js 16 renamed Middleware to Proxy. Same behaviour, new filename —
 * `src/proxy.ts`, sitting alongside `app/`.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  /*
   * Run on everything except static assets and image files. Auth wants to run
   * broadly, but matching `_next/static` would refresh the session on every
   * chunk request for no benefit.
   *
   * `models/` is excluded for the same reason and one sharper one. It holds the
   * baked mannequin — a .glb and its region map — which the 3D viewer fetches
   * through GLTFLoader. A loader that gets handed a redirect to the login page
   * doesn't report an auth problem; it reports a parse failure on HTML, which
   * is a considerably worse thing to debug.
   */
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|models/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|glb)$).*)",
  ],
};
