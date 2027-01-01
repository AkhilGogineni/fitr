import { NextResponse, type NextRequest } from "next/server";

import { serverEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * A garment cutout, served from this origin so WebGL will accept it.
 *
 * Everywhere else in the app an image is an `<img src>` pointed straight at
 * R2, and that stays true — `r2.ts` is explicit that image bytes are not
 * supposed to pass through Vercel, and for intake they still don't. A texture
 * is the one case where that rule cannot hold, and the reason is a browser
 * rule rather than a preference: uploading a cross-origin image into a WebGL
 * texture is forbidden unless the response carried `Access-Control-Allow-Origin`,
 * and it fails by *throwing during upload*, after the image itself has loaded
 * fine. The garment silently falls back to flat colour and the photo looks like
 * it was never wired up at all — which is exactly what it looked like.
 *
 * The alternative is a CORS policy on the bucket, which is the tidier fix and
 * is also a Cloudflare dashboard setting nobody can see from inside the code.
 * Making the URL same-origin removes the question: there is no cross-origin
 * request left to be refused.
 *
 * Cheap enough to be worth it. Cutouts are a few hundred KB, a viewer sees the
 * handful of garments on one body rather than a whole wardrobe, and the keys
 * are content-addressed UUIDs — so the immutable cache below means the second
 * view of an outfit costs nothing at all.
 */

/** How `buildObjectKey` in `lib/r2.ts` builds a key: `<uuid>/<kind>/<uuid>.<ext>`. */
const KEY_PATTERN =
  /^[0-9a-f-]{36}\/(?:original|cutout|capture)\/[0-9a-f-]{36}\.(?:png|jpg|jpeg|webp)$/i;

export async function GET(
  _request: NextRequest,
  context: RouteContext<"/api/texture/[...key]">,
) {
  const { key: segments } = await context.params;
  const key = segments.join("/");

  if (!KEY_PATTERN.test(key)) {
    return new NextResponse("not a wardrobe object key", { status: 400 });
  }

  // The first segment of every key *is* the owner's id, which makes the
  // ownership check a string comparison rather than a database round trip.
  // Worth stating plainly: without it this route is an authenticated proxy for
  // any object in the bucket, which is a strictly worse thing than the public
  // URL it replaces.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !key.startsWith(`${user.id}/`)) {
    return new NextResponse("not yours", { status: 404 });
  }

  const upstream = await fetch(
    `${serverEnv().R2_PUBLIC_BASE_URL.replace(/\/$/, "")}/${key}`,
    { cache: "no-store" },
  );
  if (!upstream.ok || !upstream.body) {
    return new NextResponse("no such object", { status: upstream.status });
  }

  return new NextResponse(upstream.body, {
    headers: {
      "content-type": upstream.headers.get("content-type") ?? "image/png",
      // The key contains a UUID, so a given URL's bytes never change.
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
}
