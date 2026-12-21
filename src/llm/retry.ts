const ATTEMPTS = 3;

// 4xx other than 429 (bad key, bad request) fails the same way every time, so it is not retried.
function retryable(e: unknown) {
  const status = (e as { status?: unknown }).status;
  return typeof status !== "number" || status === 429 || status >= 500;
}

// `first` runs once; the later attempts run `again`, which resumes the graph from its last checkpoint.
// Throws the last error when every attempt fails.
export async function runWithRetry(first: () => Promise<unknown>, again: () => Promise<unknown>) {
  for (let i = 1; ; i++) {
    try {
      return await (i === 1 ? first() : again());
    } catch (e) {
      console.error(`llm attempt ${i}/${ATTEMPTS} failed`, e);
      if (i === ATTEMPTS || !retryable(e)) throw e;
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}
