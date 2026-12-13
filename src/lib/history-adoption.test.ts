import { describe, expect, it } from "vitest";
import { subscribeToPushState } from "./history-adoption";

type Call = { self: unknown; args: unknown[] };

function fakeHistory() {
  const calls: Call[] = [];
  const log: string[] = [];
  const history = {
    pushState(this: unknown, ...args: unknown[]) {
      calls.push({ self: this, args });
      log.push("native");
    },
  };
  return { history, calls, log };
}

describe("subscribeToPushState", () => {
  it("notifies subscribers only after the native pushState runs", () => {
    const { history, log } = fakeHistory();
    subscribeToPushState(history as never, () => log.push("listener"));

    history.pushState(null, "", "/?theme=x");

    expect(log).toEqual(["native", "listener"]);
  });

  it("forwards this and every argument to the pushState found at install time", () => {
    const { history, calls } = fakeHistory();
    subscribeToPushState(history as never, () => {});
    const state = { __NA: true };

    history.pushState(state, "", "/?q=a");

    expect(calls).toEqual([{ self: history, args: [state, "", "/?q=a"] }]);
  });

  it("calls a foreign wrapper that was installed before subscribing and leaves it intact", () => {
    const { history, log } = fakeHistory();
    const foreign = history.pushState;
    const seen: string[] = [];
    history.pushState = function (this: unknown, ...args: unknown[]) {
      seen.push("foreign");
      foreign.apply(this, args as never);
    };

    subscribeToPushState(history as never, () => log.push("listener"));
    history.pushState(null, "", "/");

    expect(seen).toEqual(["foreign"]);
    expect(log).toEqual(["native", "listener"]);
  });

  it("keeps a foreign wrapper that was installed over ours in place", () => {
    const { history, log } = fakeHistory();
    subscribeToPushState(history as never, () => log.push("listener"));
    const ours = history.pushState;
    const seen: string[] = [];
    const foreignOuter = function (this: unknown, ...args: unknown[]) {
      seen.push("foreign-outer");
      ours.apply(this, args as never);
    };
    history.pushState = foreignOuter;

    subscribeToPushState(history as never, () => log.push("second"));
    history.pushState(null, "", "/");

    expect(history.pushState).toBe(foreignOuter);
    expect(seen).toEqual(["foreign-outer"]);
    expect(log).toEqual(["native", "listener", "second"]);
  });

  it("keeps exactly one wrapper layer across repeated subscribe and unsubscribe cycles", () => {
    const { history, calls } = fakeHistory();
    let fired = 0;
    subscribeToPushState(history as never, () => {});
    const installed = history.pushState;

    for (let cycle = 0; cycle < 5; cycle++) {
      const unsubscribe = subscribeToPushState(history as never, () => {
        fired += 1;
      });
      unsubscribe();
    }

    expect(history.pushState).toBe(installed);
    history.pushState(null, "", "/");
    expect(calls).toHaveLength(1);
    expect(fired).toBe(0);
  });

  it("does not call a listener after it unsubscribes", () => {
    const { history } = fakeHistory();
    let fired = 0;
    const unsubscribe = subscribeToPushState(history as never, () => {
      fired += 1;
    });

    history.pushState(null, "", "/a");
    unsubscribe();
    history.pushState(null, "", "/b");

    expect(fired).toBe(1);
  });

  it("treats a second install as a no-op and notifies every live listener", () => {
    const { history, calls } = fakeHistory();
    const seen: string[] = [];
    subscribeToPushState(history as never, () => seen.push("a"));
    const installed = history.pushState;

    subscribeToPushState(history as never, () => seen.push("b"));

    expect(history.pushState).toBe(installed);
    history.pushState(null, "", "/");
    expect(calls).toHaveLength(1);
    expect(seen).toEqual(["a", "b"]);
  });

  it("lets a listener unsubscribe during dispatch without skipping the others", () => {
    const { history } = fakeHistory();
    const seen: string[] = [];
    let unsubscribeFirst = () => {};
    unsubscribeFirst = subscribeToPushState(history as never, () => {
      seen.push("first");
      unsubscribeFirst();
    });
    subscribeToPushState(history as never, () => seen.push("second"));

    history.pushState(null, "", "/a");
    history.pushState(null, "", "/b");

    expect(seen).toEqual(["first", "second", "second"]);
  });
});
