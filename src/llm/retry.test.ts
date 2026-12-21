import { describe, expect, it, vi } from "vitest";
import { runWithRetry } from "./retry";

vi.useFakeTimers({ shouldAdvanceTime: true });
vi.spyOn(console, "error").mockImplementation(() => {});

describe("runWithRetry", () => {
  it("retries transient errors with `again` and stops at the first success", async () => {
    const first = vi.fn().mockRejectedValue(new Error("network"));
    const again = vi.fn().mockRejectedValueOnce({ status: 503 }).mockResolvedValue("ok");
    await expect(runWithRetry(first, again)).resolves.toBe("ok");
    expect(first).toHaveBeenCalledTimes(1);
    expect(again).toHaveBeenCalledTimes(2);
  });

  it("throws after 3 failed attempts", async () => {
    const first = vi.fn().mockRejectedValue({ status: 429 });
    const again = vi.fn().mockRejectedValue({ status: 429 });
    await expect(runWithRetry(first, again)).rejects.toEqual({ status: 429 });
    expect(first.mock.calls.length + again.mock.calls.length).toBe(3);
  });

  it("does not retry a 401", async () => {
    const first = vi.fn().mockRejectedValue({ status: 401 });
    const again = vi.fn();
    await expect(runWithRetry(first, again)).rejects.toEqual({ status: 401 });
    expect(again).not.toHaveBeenCalled();
  });
});
