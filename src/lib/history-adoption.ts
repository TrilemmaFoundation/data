// Notifies subscribers after every pushState, so a view can adopt a URL that the
// router or another script pushed. One wrapper is installed per history object and
// never removed; subscribers come and go through the returned unsubscribe function.
// replaceState is deliberately not observed: this app's own replace writes already
// update its state, and it does not rely on external replaces.

type PushState = (data: unknown, unused: string, url?: string | URL | null) => void;
type Hub = { listeners: Set<() => void> };

const hubs = new WeakMap<object, Hub>();

function hubFor(history: { pushState: PushState }): Hub {
  const existing = hubs.get(history);
  if (existing) return existing;

  const hub: Hub = { listeners: new Set() };
  // Capture whatever pushState is in place now, including a foreign wrapper, and call it.
  const previousPushState: PushState = history.pushState;
  history.pushState = function pushStateWithNotify(this: unknown, ...args: Parameters<PushState>) {
    previousPushState.apply(this, args);
    for (const listener of [...hub.listeners]) listener();
  };
  hubs.set(history, hub);
  return hub;
}

export function subscribeToPushState(
  history: { pushState: PushState },
  listener: () => void,
): () => void {
  const { listeners } = hubFor(history);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
