import { eq } from "drizzle-orm";
import NextAuth from "next-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import Google from "next-auth/providers/google";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "@/db";
import { accounts, sessions, users, verificationTokens } from "@/db/schema";

// Reads AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET from env.
export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [Google],
});

// For per-user pages and actions: request-time render, signed-in user or back to home.
export async function requireUserId(): Promise<string> {
  await connection();
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  return session.user.id;
}

export async function hasLlmConsent(userId: string): Promise<boolean> {
  const [u] = await db.select({ at: users.llmConsentAt }).from(users).where(eq(users.id, userId));
  return !!u?.at;
}

// For LLM features: user text goes to Google Gemini, so recorded consent is required first.
export async function requireConsent(): Promise<string> {
  const userId = await requireUserId();
  if (!(await hasLlmConsent(userId))) redirect("/consent");
  return userId;
}
