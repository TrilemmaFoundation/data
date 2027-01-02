import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// The matcher Vercel compiles `source` with, as bundled with Next.js.
const { sourceToRegex } = createRequire(import.meta.url)(
  "next/dist/compiled/@vercel/routing-utils/superstatic.js",
) as { sourceToRegex: (source: string) => { src: string } };

describe("vercel security headers", () => {
  it("sets the same restrictive browser headers used by other Foundation sites", () => {
    const config = JSON.parse(readFileSync("vercel.json", "utf8")) as {
      headers: Array<{
        source: string;
        headers: Array<{ key: string; value: string }>;
      }>;
    };
    const globalRule = config.headers.find((rule) => rule.source === "/(.*)");
    const headers = new Map(
      globalRule?.headers.map((header) => [header.key, header.value]),
    );
    expect(headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(headers.get("Content-Security-Policy")).toContain("va.vercel-scripts.com");
    expect(headers.get("Content-Security-Policy")).toContain("script-src 'self' 'unsafe-inline'");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
  });
});

describe("vercel redirects", () => {
  const { redirects } = JSON.parse(readFileSync("vercel.json", "utf8")) as {
    redirects: Array<{ source: string; destination: string; permanent: boolean }>;
  };
  const redirectFor = (path: string) =>
    redirects.find((rule) => new RegExp(sourceToRegex(rule.source).src).test(path));

  it.each(["/apps", "/apps/", "/apps/travelcanary", "/apps/travelcanary/"])(
    "permanently redirects the removed %s to the catalog",
    (path) => {
      expect(redirectFor(path)).toMatchObject({ destination: "/", permanent: true });
    },
  );

  it.each(["/", "/apps-extra", "/datasets"])("does not redirect %s", (path) => {
    expect(redirectFor(path)).toBeUndefined();
  });
});
