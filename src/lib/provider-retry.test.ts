import { afterEach, expect, it, vi } from "vitest";
import { providerContracts } from "./provider-contracts";
import { checkProviderContract } from "./provider-validation";

const valid = providerContracts["nasa-firms"].valid;
function success() {
  return new Response(valid.body, { headers: { "content-type": valid.contentType } });
}

afterEach(() => { vi.useRealTimers(); });

it.each([502, 504])("retries HTTP %i once with a fresh signal and validates the response", async (status) => {
  vi.useFakeTimers();
  const first = new Response("gateway", { status });
  const fetchImpl = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(success());
  const pending = checkProviderContract("nasa-firms", { fetchImpl, retryTransient: true });
  await vi.advanceTimersByTimeAsync(4999);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  expect(first.bodyUsed).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  await expect(pending).resolves.toEqual([]);
  expect(fetchImpl.mock.calls[0][1].signal).not.toBe(fetchImpl.mock.calls[1][1].signal);
});

it("reports the second failure and does not retry it", async () => {
  vi.useFakeTimers();
  const fetchImpl = vi.fn().mockImplementation(() => new Response(null, { status: 502 }));
  const pending = checkProviderContract("nasa-firms", { fetchImpl, retryTransient: true });
  await vi.runAllTimersAsync();
  await expect(pending).resolves.toEqual(["provider contract returned HTTP 502"]);
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

it.each([403, 429, 451, 500, 502])("respects denials and provider retry instructions for %i", async (status) => {
  const headers = new Headers();
  if (status === 502) headers.set("Retry-After", "60");
  const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status, headers }));
  await expect(checkProviderContract("nasa-firms", { fetchImpl, retryTransient: true })).resolves.toEqual([
    `provider contract returned HTTP ${status}`,
  ]);
  expect(fetchImpl).toHaveBeenCalledOnce();
});

it.each(["fetch", "body"])("retries a %s timeout without accepting a malformed second response", async (phase) => {
  vi.useFakeTimers();
  const fetchImpl = vi.fn().mockImplementationOnce((_url, init) =>
    phase === "fetch"
      ? new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("timeout"))))
      : new Response(new ReadableStream(), { headers: { "content-type": valid.contentType } }),
  ).mockResolvedValueOnce(new Response("bad", { headers: { "content-type": "text/html" } }));
  const pending = checkProviderContract("nasa-firms", { fetchImpl, timeoutMs: 10, retryTransient: true });
  await vi.advanceTimersByTimeAsync(5010);
  await expect(pending).resolves.toEqual(["unexpected provider content type: text/html"]);
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

it("keeps gateway status when an error response cannot be canceled", async () => {
  const body = new ReadableStream({ cancel() { return Promise.reject(new Error("closed")); } });
  const fetchImpl = vi.fn().mockResolvedValue(new Response(body, { status: 502 }));
  await expect(checkProviderContract("nasa-firms", { fetchImpl })).resolves.toEqual(["provider contract returned HTTP 502"]);
});
