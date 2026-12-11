import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";

let saver: Promise<PostgresSaver> | undefined;

// One pool per serverless instance; setup() is idempotent (CREATE IF NOT EXISTS).
export function getCheckpointer(): Promise<PostgresSaver> {
  saver ??= (async () => {
    const s = PostgresSaver.fromConnString(process.env.DATABASE_URL!, { schema: "langgraph" });
    await s.setup();
    return s;
  })();
  return saver;
}
