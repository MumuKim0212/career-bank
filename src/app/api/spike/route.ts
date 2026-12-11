import { auth, hasLlmConsent } from "@/auth";
import { resumeSpike, startSpike } from "@/llm/spike/graph";

// Long LLM step; raise if Vercel cuts it off.
export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!(await hasLlmConsent(session.user.id))) return Response.json({ error: "consent required" }, { status: 403 });

  const body = (await req.json()) as { threadId?: string; topic?: string; edited?: string };
  // Scope threads to the user so one user cannot resume another's thread.
  const scoped = (id: string) => `${session.user!.id}:${id}`;
  if (body.edited !== undefined && body.threadId) {
    return Response.json(await resumeSpike(scoped(body.threadId), body.edited));
  }
  if (!body.topic) return Response.json({ error: "topic required" }, { status: 400 });
  const threadId = crypto.randomUUID();
  return Response.json({ threadId, ...(await startSpike(scoped(threadId), body.topic)) });
}
