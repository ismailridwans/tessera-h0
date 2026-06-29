import { describe, it, expect, beforeEach } from "vitest";
import { withOccRetry, occStats, RetryableConflict, SoldOut } from "@/db/occ";

function conflict(): Error {
  const e = new Error("serialization failure") as Error & { code: string };
  e.code = "40001";
  return e;
}

beforeEach(() => {
  occStats.retries = 0;
  occStats.conflicts = 0;
  occStats.committed = 0;
});

describe("withOccRetry", () => {
  it("returns the value and counts a commit on first success", async () => {
    const result = await withOccRetry(async () => 42);
    expect(result).toBe(42);
    expect(occStats.committed).toBe(1);
    expect(occStats.retries).toBe(0);
  });

  it("retries on SQLSTATE 40001 then succeeds", async () => {
    let calls = 0;
    const result = await withOccRetry(
      async () => {
        calls++;
        if (calls < 3) throw conflict();
        return "ok";
      },
      { baseDelayMs: 1, maxDelayMs: 2 },
    );
    expect(result).toBe("ok");
    expect(calls).toBe(3);
    expect(occStats.retries).toBe(2);
  });

  it("retries on a lost-shard RetryableConflict", async () => {
    let calls = 0;
    const result = await withOccRetry(
      async () => {
        calls++;
        if (calls < 2) throw new RetryableConflict();
        return "won";
      },
      { baseDelayMs: 1 },
    );
    expect(calls).toBe(2);
    expect(result).toBe("won");
  });

  it("does NOT retry a non-retryable error (SoldOut)", async () => {
    let calls = 0;
    await expect(
      withOccRetry(async () => {
        calls++;
        throw new SoldOut();
      }),
    ).rejects.toBeInstanceOf(SoldOut);
    expect(calls).toBe(1);
    expect(occStats.retries).toBe(0);
  });

  it("gives up after maxRetries on a persistent conflict", async () => {
    let calls = 0;
    await expect(
      withOccRetry(
        async () => {
          calls++;
          throw conflict();
        },
        { maxRetries: 3, baseDelayMs: 1, maxDelayMs: 2 },
      ),
    ).rejects.toBeTruthy();
    expect(calls).toBe(4); // initial attempt + 3 retries
  });
});
