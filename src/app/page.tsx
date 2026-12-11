import Link from "next/link";
import { connection } from "next/server";
import { auth, signIn, signOut } from "@/auth";
import SpikeForm from "./spike-form";

// Per-user page behind auth; nothing to prerender.
export const instant = false;

export default async function Home() {
  // Auth.js uses crypto before reading cookies; mark the render as request-time first.
  await connection();
  const session = await auth();

  if (!session?.user) {
    return (
      <form
        action={async () => {
          "use server";
          await signIn("google");
        }}
      >
        <button type="submit">구글로 로그인</button>
      </form>
    );
  }

  return (
    <main>
      <p>{session.user.email}</p>
      <p>
        <Link href="/experiences">경험 목록</Link>
      </p>
      <form
        action={async () => {
          "use server";
          await signOut();
        }}
      >
        <button type="submit">로그아웃</button>
      </form>
      <SpikeForm />
    </main>
  );
}
