"use client";

import Link from "next/link";
import type { FoundationLinkProps } from "@/design/FoundationLink";
import { CONTRIBUTE_APP_PATH } from "@/lib/seo";

/** The contribution studio is heavy, so its link is not prefetched. */
const NO_PREFETCH_HREFS: readonly string[] = [CONTRIBUTE_APP_PATH];

/** Adapts next/link to the shared Foundation link contract. */
export function FoundationRouterLink({ href, ref, ...props }: FoundationLinkProps) {
  const prefetch = NO_PREFETCH_HREFS.includes(href) ? false : undefined;
  return <Link {...props} ref={ref} href={href} prefetch={prefetch} />;
}
