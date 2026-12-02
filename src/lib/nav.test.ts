import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SiteHeader } from "@/components/SiteChrome";

const route = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
}));

/** Labels of the header links marked aria-current="page" on a route. */
function currentLabels(pathname: string): string[] {
  route.pathname = pathname;
  const html = renderToStaticMarkup(createElement(SiteHeader));
  const labels = [...html.matchAll(/<a\b[^>]*aria-current="page"[^>]*>([^<]*)<\/a>/g)].map(
    (match) => match[1],
  );
  return [...new Set(labels)];
}

describe("primary navigation current paths", () => {
  it.each<[string, string[]]>([
    ["/", ["Datasets"]],
    ["/datasets/nws-weather-api", ["Datasets"]],
    ["/datasets/nws-weather-api/", ["Datasets"]],
    ["/themes/environment-hazards", ["Datasets"]],
    ["/themes/environment-hazards/", ["Datasets"]],
    ["/datasets/apps", ["Datasets"]],
    ["/collections", ["Build Paths"]],
    ["/collections/", ["Build Paths"]],
    ["/collections/first-builds", ["Build Paths"]],
    ["/apps", ["Apps"]],
    ["/apps/", ["Apps"]],
    ["/apps/travelcanary", ["Apps"]],
    ["/apps/travelcanary/", ["Apps"]],
    ["/app", []],
    ["/apps-extra", []],
    ["/contribute", ["Contribute"]],
    ["/contribute/", ["Contribute"]],
    ["/compare", []],
    ["/compare/", []],
  ])("marks the matching header link current on %s", (pathname, labels) => {
    expect(currentLabels(pathname)).toEqual(labels);
  });
});
