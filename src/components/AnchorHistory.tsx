"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * A plain in-page link creates a history entry without Next's router state, and
 * Next ignores Back to such an entry. Replacing it makes Next write its state.
 * next/link is not used instead: it leaves focus on the link, and a second tap
 * on the same link scrolls away from the section.
 *
 * An entry made before hydration can belong to another page than the one on
 * screen. Saving this page's state there would be wrong, so that one reloads.
 */
export function AnchorHistory() {
  const pathname = usePathname();
  useEffect(() => {
    // Read after the router has written it for the page on show. A later read
    // could describe a page that is still loading.
    const shown: unknown = window.history.state;
    const record = (event: PopStateEvent) => {
      if (event.state !== null) return;
      if (window.location.pathname !== pathname) window.location.reload();
      else window.history.replaceState(shown, "", window.location.href);
    };
    window.addEventListener("popstate", record);
    return () => window.removeEventListener("popstate", record);
  }, [pathname]);
  return null;
}
