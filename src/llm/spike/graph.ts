// M0 spike: checks that a checkpointed graph pauses in one request and resumes in another on serverless.
import { Annotation, Command, END, START, StateGraph, interrupt } from "@langchain/langgraph";
import { getModel } from "@/llm/model";
import { getCheckpointer } from "@/llm/checkpointer";

const State = Annotation.Root({
  topic: Annotation<string>,
  draft: Annotation<string>,
  final: Annotation<string>,
});

const builder = new StateGraph(State)
  .addNode("write", async (s) => {
    const res = await getModel().invoke(`다음 주제로 한 문장만 쓰세요: ${s.topic}`);
    return { draft: String(res.content) };
  })
  .addNode("review", (s) => {
    const edited = interrupt<{ draft: string }, string>({ draft: s.draft });
    return { final: edited };
  })
  .addEdge(START, "write")
  .addEdge("write", "review")
  .addEdge("review", END);

async function graph() {
  return builder.compile({ checkpointer: await getCheckpointer() });
}

export async function startSpike(threadId: string, topic: string) {
  return (await graph()).invoke({ topic }, { configurable: { thread_id: threadId } });
}

export async function resumeSpike(threadId: string, edited: string) {
  return (await graph()).invoke(new Command({ resume: edited }), { configurable: { thread_id: threadId } });
}
