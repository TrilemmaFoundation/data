import { APPS_PATH, COLLECTIONS_PATH, CONTRIBUTE_APP_PATH } from "./seo";

/**
 * Pathname prefixes that mark each primary destination current. FoundationHeader matches
 * them as an exact path or a path-segment prefix, so "/apps" covers "/apps/travelcanary".
 */
export const primaryActivePaths = {
  datasets: ["/", "/datasets", "/themes"],
  apps: [APPS_PATH],
  collections: [COLLECTIONS_PATH],
  contribute: [CONTRIBUTE_APP_PATH],
} as const;
