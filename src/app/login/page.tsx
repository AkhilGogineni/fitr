import { LoginCard } from "./login-card";

export const metadata = { title: "Sign in" };

/**
 * Sign-in hangs like the app's first tag.
 *
 * One kraft ticket on the canvas, punched and strung, carrying the name in
 * the display voice. Nothing else competes — this screen has one job twice
 * (sign in, or decide to).
 */
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-16">
      <div className="w-full max-w-[21rem] sm:max-w-sm">
        <LoginCard next={typeof next === "string" ? next : "/wardrobe"} />
      </div>
    </main>
  );
}
