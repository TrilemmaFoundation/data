import { COLLECTIONS_PATH, CONTRIBUTE_APP_PATH } from "./seo";

/**
 * Pathname prefixes that mark each primary destination current. FoundationHeader matches
 * them as an exact path or a path-segment prefix, so "/collections" covers "/collections/first-builds".
 */
export const primaryActivePaths = {
  datasets: ["/", "/datasets", "/themes"],
  collections: [COLLECTIONS_PATH],
  contribute: [CONTRIBUTE_APP_PATH],
} as const;
