"use client";

import { usePathname } from "next/navigation";
import {
  FoundationHeader,
  type FoundationHeaderItem,
} from "@/design/FoundationHeader";
import { siteCopy } from "@/content/site-copy";
import { primaryActivePaths } from "@/lib/nav";
import { FOUNDATION_URL } from "@/lib/seo";
import { FoundationRouterLink } from "./foundation/FoundationRouterLink";

const items: readonly FoundationHeaderItem[] = [
  {
    type: "link",
    id: "datasets",
    label: siteCopy.datasetsNavigationLabel,
    href: "/",
    activePaths: primaryActivePaths.datasets,
    placement: "left",
  },
  {
    type: "link",
    id: "apps",
    label: siteCopy.appsNavigationLabel,
    href: "/apps",
    activePaths: primaryActivePaths.apps,
    placement: "left",
  },
  {
    type: "link",
    id: "build-paths",
    label: siteCopy.collectionsNavigationLabel,
    href: "/collections",
    activePaths: primaryActivePaths.collections,
    placement: "left",
  },
  {
    type: "link",
    id: "contribute",
    label: siteCopy.contributeLabel,
    href: "/contribute",
    activePaths: primaryActivePaths.contribute,
    placement: "left",
  },
];

// The main element, skip link, and footer are inert while the mobile menu is open.
const inertTargets = ["#main-content", ".skip-link", ".foundation-footer"];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <FoundationHeader
      items={items}
      currentPath={pathname}
      homeHref={FOUNDATION_URL}
      siteName={siteCopy.productLabel}
      siteHref="/"
      LinkComponent={FoundationRouterLink}
      scrollContainerId="main-content"
      inertTargets={inertTargets}
    />
  );
}
