import { describe, expect, it, vi } from "vitest";
import { getAllDatasets } from "./datasets";
import type { Dataset } from "./schema";
import { closePinnedAgents } from "./http-validation";
import {
  checkUrl as checkUrlWithDns,
  exceptionExpiryWarnings,
  EXCEPTION_WARNING_DAYS,
  listUrlExceptions,
  URL_CHECK_CONCURRENCY,
  URL_CHECK_TIMEOUT_MS,
  URL_RETRY_DELAYS_MS,
  validateDatasetUrls,
} from "./url-validation";

// Route undici's fetch through the global one so tests can stub it.
vi.mock("undici", async (importOriginal) => ({
  ...(await importOriginal<typeof import("undici")>()),
  fetch: (input: string | URL | Request, init?: RequestInit) => fetch(input, init),
}));

const publicResolver = async () => [
  { address: "93.184.216.34", family: 4 },
];

function checkUrl(
  url: string,
  options: Parameters<typeof checkUrlWithDns>[1] = {},
) {
  return checkUrlWithDns(url, { resolveHost: publicResolver, ...options });
}

function pageResponse(
  body: BodyInit | null,
  url: string,
  status = 200,
): Response {
  const response = new Response(body, { status });
  Object.defineProperty(response, "url", { value: url });
  return response;
}

describe("checkUrl", () => {
  it("accepts an IPv6-only public hostname", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      pageResponse("Expected page", "https://example.com/catalog"),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        resolveHost: async () => [
          { address: "2001:4860:4860::8888", family: 6 },
        ],
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({ ok: true, messages: [] });
  });

  it("accepts a public IPv6 address with a zone ID", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      pageResponse("Expected page", "https://example.com/catalog"),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        resolveHost: async () => [
          { address: "2001:4860:4860::8888%eth0", family: 6 },
        ],
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({ ok: true, messages: [] });
    expect(fetchImpl).toHaveBeenCalled();
  });

  it.each(["2001:4860:4860::8888%", "[2001:4860:4860::8888%eth0]"])(
    "accepts public global IPv6 %s after stripping zone decorations",
    async (address) => {
      const fetchImpl = vi.fn().mockResolvedValue(
        pageResponse("Expected page", "https://example.com/catalog"),
      );
      await expect(
        checkUrl("https://example.com/catalog", {
          fetchImpl: fetchImpl as typeof fetch,
          resolveHost: async () => [{ address, family: 6 }],
          expectedMarker: "Expected page",
        }),
      ).resolves.toEqual({ ok: true, messages: [] });
      expect(fetchImpl).toHaveBeenCalled();
    },
  );

  it("falls back to GET and retries one transient failure", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const delay = vi.fn().mockResolvedValue(undefined);

    await expect(
      checkUrl("https://example.com", {
        fetchImpl: fetchImpl as typeof fetch,
        delay,
      }),
    ).resolves.toEqual({ ok: true, messages: [] });
    expect(fetchImpl.mock.calls.map(([, init]) => init?.method)).toEqual([
      "HEAD",
      "GET",
      "GET",
    ]);
    expect(delay).toHaveBeenCalledOnce();
  });

  it("accepts a reachable HEAD response without a GET", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    await expect(
      checkUrl("https://example.com", { fetchImpl: fetchImpl as typeof fetch }),
    ).resolves.toEqual({ ok: true, messages: [] });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("verifies the final host and page marker with a GET", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      pageResponse(
        "<title>Example DATASET Downloads</title>",
        "https://example.com/downloads",
      ),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "Example Dataset Downloads",
      }),
    ).resolves.toEqual({ ok: true, messages: [] });
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
  });

  it("reports an unexpected host even if discarding the body fails", async () => {
    const body = new ReadableStream({
      cancel: () => Promise.reject(new Error("cancel failed")),
    });
    const fetchImpl = vi.fn().mockResolvedValue(
      pageResponse(body, "https://lookalike.example/catalog"),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [expect.stringContaining("redirected to unexpected host lookalike.example")],
    });
  });

  it("rejects redirects to another host", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      pageResponse("Expected page", "https://lookalike.example/catalog"),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [
        "https://example.com/catalog redirected to unexpected host lookalike.example",
      ],
    });
  });

  it("blocks cross-host redirects before requesting the destination", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response("redirecting", {
        status: 302,
        headers: { location: "https://internal.example/private" },
      }),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [
        "https://internal.example/private redirected to unexpected host internal.example",
      ],
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("blocks HTTPS downgrade redirects before requesting them", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: "http://example.com/private" },
      }),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [
        "http://example.com/private must use HTTPS without embedded credentials",
      ],
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("revalidates DNS on same-host redirects", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, { status: 302, headers: { location: "/final" } }),
      )
      .mockResolvedValueOnce(
        pageResponse("Expected page", "https://example.com/final"),
      );
    const resolveHost = vi.fn(publicResolver);
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        resolveHost,
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({ ok: true, messages: [] });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(resolveHost).toHaveBeenCalledTimes(2);
  });

  it("rejects malformed and excessive redirects", async () => {
    const missingLocation = vi.fn().mockResolvedValue(
      new Response(null, { status: 302 }),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: missingLocation as typeof fetch,
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [
        "https://example.com/catalog redirected without a Location header",
      ],
    });

    const looping = vi.fn().mockResolvedValue(
      new Response(null, { status: 302, headers: { location: "/again" } }),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: looping as typeof fetch,
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: ["https://example.com/catalog exceeded 5 redirects"],
    });
    expect(looping).toHaveBeenCalledTimes(6);
  });

  it.each([
    ["127.0.0.1", 4],
    ["127.000.000.001", 4],
    ["10.0.0.1", 4],
    ["100.64.0.1", 4],
    ["169.254.169.254", 4],
    ["172.16.0.1", 4],
    ["192.168.0.1", 4],
    ["127.0.0.1", 6],
    ["::1", 6],
    ["::7f00:1", 6],
    ["::127.0.0.1", 6],
    ["0:0:0:0:0:0:7f00:1", 6],
    ["::ffff:127.0.0.1", 6],
    ["::ffff:127.000.000.001", 6],
    ["0:0:0:0:0:ffff:127.0.0.1", 6],
    ["0:0:0:0:0:ffff:7f00:1", 6],
    ["[::ffff:127.0.0.1]", 6],
    ["::ffff:127.0.0.1%lo0", 6],
    ["::ffff:127.0.0.1%1", 6],
    ["[::ffff:127.0.0.1%eth0]", 6],
    ["::ffff:127.0.0.1%", 6],
    ["64:ff9b::7f00:1", 6],
    ["64:ff9b::7f00:1%lo0", 6],
    ["::127.0.0.1%lo0", 6],
    ["::7f00:1%1", 6],
    ["64:ff9b::a9fe:a9fe", 6],
    ["64:ff9b::169.254.169.254", 6],
    ["64:ff9b:0:0:0:0:7f00:1", 6],
    ["nope", 4],
    ["fc00::1", 6],
    ["fe80::1", 6],
    ["fe80::1%lo0", 6],
    ["8.8.8.8", 0],
  ])("blocks unsafe resolved address %s family %s", async (address, family) => {
    const fetchImpl = vi.fn();
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        resolveHost: async () => [{ address, family }],
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [
        `https://example.com/catalog resolved to blocked address ${address}`,
      ],
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    "::ffff:8.8.8.8",
    "::ffff:808:808",
    "64:ff9b::808:808",
    "64:ff9b::8.8.8.8",
    "::8.8.8.8",
    "::808:808",
    "::ffff:8.8.8.8%eth0",
    "::ffff:8.8.8.8%",
    "::FFFF:8.8.8.8%ETH0",
    "::8.8.8.8%eth0",
    "64:ff9b::8.8.8.8%eth0",
  ])("treats public embedded IPv4 %s as public", async (address) => {
    const fetchImpl = vi.fn().mockResolvedValue(
      pageResponse("Expected page", "https://example.com/catalog"),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        resolveHost: async () => [{ address, family: 6 }],
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({ ok: true, messages: [] });
    expect(fetchImpl).toHaveBeenCalled();
  });

  it.each([
    "1::2::3",
    "::ffff:256.0.0.1",
    "::ffff:1.2",
    "1:2:3:4:5:6:7:8:9",
    "1:2:3:4:5:6::7:8:9",
    "1:2:3",
    "::gggg",
    "gggg::1",
    "[::1",
  ])("blocks unparsed IPv6 %s", async (address) => {
    const fetchImpl = vi.fn();
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        resolveHost: async () => [{ address, family: 6 }],
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [
        `https://example.com/catalog resolved to blocked address ${address}`,
      ],
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("maps hex IPv4-mapped IPv6 addresses onto the IPv4 block list", async () => {
    const fetchImpl = vi.fn();
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        resolveHost: async () => [{ address: "::ffff:7f00:1", family: 6 }],
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: ["https://example.com/catalog resolved to blocked address ::ffff:7f00:1"],
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects empty DNS results and private literal addresses", async () => {
    const fetchImpl = vi.fn();
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        resolveHost: async () => [],
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [
        "https://example.com/catalog did not resolve to an IP address",
      ],
    });
    await expect(
      checkUrlWithDns("https://127.0.0.1/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [
        "https://127.0.0.1/catalog resolved to blocked address 127.0.0.1",
      ],
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    "https://127.1/catalog",
    "https://2130706433/catalog",
    "https://[::1]/catalog",
    "https://[::ffff:127.0.0.1]/catalog",
  ])("blocks normalized private literal %s", async (url) => {
    const fetchImpl = vi.fn();
    const result = await checkUrlWithDns(url, {
      fetchImpl: fetchImpl as typeof fetch,
    });
    expect(result.ok).toBe(false);
    expect(result.messages[0]).toContain("resolved to blocked address");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a hostname when any resolved address is private", async () => {
    const fetchImpl = vi.fn();
    const result = await checkUrl("https://example.com/catalog", {
      fetchImpl: fetchImpl as typeof fetch,
      resolveHost: async () => [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.1", family: 4 },
      ],
      expectedMarker: "Expected page",
    });
    expect(result).toEqual({
      ok: false,
      messages: [
        "https://example.com/catalog resolved to blocked address 10.0.0.1",
      ],
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a reachable page with the wrong content", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      pageResponse("A generic landing page", "https://example.com/catalog"),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "Expected dataset page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [
        'https://example.com/catalog did not contain expected page marker "Expected dataset page"',
      ],
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("reports a wrong page returned after a transient retry", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        pageResponse("Generic page", "https://example.com/catalog"),
      );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        delay: vi.fn().mockResolvedValue(undefined),
        expectedMarker: "Expected dataset page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [
        'https://example.com/catalog did not contain expected page marker "Expected dataset page"',
      ],
    });
  });

  it("uses the requested URL when a test response has no final URL", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response("Expected dataset page", { status: 200 }));
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "Expected dataset page",
      }),
    ).resolves.toEqual({ ok: true, messages: [] });
  });

  it("rejects an oversized page before searching it", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      pageResponse("x".repeat(1_000_001), "https://example.com/catalog"),
    );
    await expect(
      checkUrl("https://example.com/catalog", {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "Expected dataset page",
      }),
    ).resolves.toEqual({
      ok: false,
      messages: ["https://example.com/catalog response exceeds 1000000 bytes"],
    });
  });

  it.each([401, 403])("rejects unapproved HTTP %s responses", async (status) => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status }));
    await expect(
      checkUrl("https://example.com/protected", {
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [`https://example.com/protected returned HTTP ${status}`],
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      "https://kalshi.com/developer-agreement",
      429,
      "Kalshi rate-limits automated validation from GitHub Actions; reconfirmed 2026-09-27",
      "2026-11-11",
      3,
    ],
    [
      "https://www.nhtsa.gov/nhtsa-datasets-and-apis",
      403,
      "NHTSA blocks automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-11",
      2,
    ],
    [
      "https://www.nhtsa.gov/about-nhtsa/terms-use",
      403,
      "NHTSA blocks automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-11",
      2,
    ],
    [
      "https://www.transit.dot.gov/ntd/monthly-ridership",
      403,
      "FTA blocks automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-13",
      2,
    ],
    [
      "https://www.gbif.org/terms",
      403,
      "GBIF blocks automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-13",
      2,
    ],
    [
      "https://www.imf.org/en/about/copyright-and-terms",
      403,
      "IMF blocks automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-13",
      2,
    ],
    [
      "https://www.earthdata.nasa.gov/engage/open-data-services-and-software/data-and-information-policy",
      403,
      "NASA Earthdata blocks automated validation from some regions; reconfirmed 2026-08-14",
      "2026-11-12",
      2,
    ],
    [
      "https://www.unhcr.org/what-we-do/data-and-publications/data-and-statistics/terms-use-datasets",
      403,
      "UNHCR blocks automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-12",
      2,
    ],
    [
      "https://collegescorecard.ed.gov/data/api/",
      403,
      "College Scorecard blocks automated validation from some regions; reconfirmed 2026-08-14",
      "2026-11-12",
      2,
    ],
    [
      "https://www.fcc.gov/BroadbandData",
      403,
      "FCC blocks automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-15",
      2,
    ],
    [
      "https://volcano.si.edu/",
      403,
      "Smithsonian GVP blocks automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-16",
      2,
    ],
    [
      "https://volcano.si.edu/gvp_webservices.cfm",
      403,
      "Smithsonian GVP blocks automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-16",
      2,
    ],
    [
      "https://lda.gov/api/",
      403,
      "Senate LDA blocks automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-16",
      2,
    ],
    [
      "https://main.un.org/securitycouncil/en/content/un-sc-consolidated-list",
      403,
      "UN Security Council pages block automated validation from some regions; reconfirmed 2026-09-27",
      "2026-11-16",
      2,
    ],
  ])(
    "allows an exact, unexpired protected-URL exception for %s",
    async (url, status, reason, expires, expectedAttempts) => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValue(new Response(null, { status }));
      await expect(
        checkUrl(url, {
          fetchImpl: fetchImpl as typeof fetch,
          today: new Date("2026-08-10T00:00:00Z"),
        }),
      ).resolves.toEqual({
        ok: true,
        messages: [],
        warnings: [
          `${url} returned HTTP ${status}; allowed until ${expires}: ${reason}`,
        ],
      });
      expect(fetchImpl).toHaveBeenCalledTimes(expectedAttempts);
    },
  );

  it("skips page identity when the UN consolidated list returns an AWS WAF challenge", async () => {
    const url = "https://main.un.org/securitycouncil/en/content/un-sc-consolidated-list";
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response("<html><title></title></html>", {
        status: 202,
        headers: { "content-type": "text/html" },
      }),
    );
    await expect(
      checkUrl(url, {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "UN Security Council Consolidated List",
        today: new Date("2026-09-27T00:00:00Z"),
      }),
    ).resolves.toEqual({
      ok: true,
      messages: [],
      warnings: [
        `${url} returned HTTP 202; allowed until 2026-11-16: UN Security Council pages block automated validation from some regions; reconfirmed 2026-09-27`,
      ],
    });
  });

  it("rejects an expired protected-URL exception", async () => {
    const url = "https://www.nhtsa.gov/nhtsa-datasets-and-apis";
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
    await expect(
      checkUrl(url, {
        fetchImpl: fetchImpl as typeof fetch,
        today: new Date("2026-11-12T00:00:00Z"),
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [`${url} returned HTTP 403`],
    });
  });

  it("skips page-identity checks for allowlisted JavaScript shells", async () => {
    const url = "https://clinicaltrials.gov/data-api/api";
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response("<html><title>ClinicalTrials.gov</title></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
    );
    await expect(
      checkUrl(url, {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "ClinicalTrials.gov API",
        today: new Date("2026-09-07T00:00:00Z"),
      }),
    ).resolves.toEqual({
      ok: true,
      messages: [],
      warnings: [
        `${url} returned HTTP 200; allowed until 2026-12-06: ClinicalTrials.gov serves a JavaScript shell without crawlable API copy; reconfirmed 2026-09-27`,
      ],
    });
  });

  it("skips page-identity checks after a transient retry on an allowlisted shell", async () => {
    const url = "https://clinicaltrials.gov/about-site/terms-conditions";
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        new Response("<html></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
      );
    const delay = vi.fn().mockResolvedValue(undefined);
    await expect(
      checkUrl(url, {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "ClinicalTrials.gov Terms and Conditions",
        delay,
        today: new Date("2026-09-07T00:00:00Z"),
      }),
    ).resolves.toEqual({
      ok: true,
      messages: [],
      warnings: [
        `${url} returned HTTP 200; allowed until 2026-12-06: ClinicalTrials.gov serves a JavaScript shell without crawlable terms copy; reconfirmed 2026-09-27`,
      ],
    });
    expect(delay).toHaveBeenCalledWith(250);
  });

  it("does not skip identity checks for unlisted statuses on an allowlisted shell", async () => {
    const url = "https://clinicaltrials.gov/data-api/api";
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response("<html></html>", {
        status: 201,
        headers: { "content-type": "text/html" },
      }),
    );
    await expect(
      checkUrl(url, {
        fetchImpl: fetchImpl as typeof fetch,
        expectedMarker: "ClinicalTrials.gov API",
        today: new Date("2026-09-07T00:00:00Z"),
      }),
    ).resolves.toEqual({
      ok: false,
      messages: [`${url} did not contain expected page marker "ClinicalTrials.gov API"`],
    });
  });

  it("allows an abort on OpenFEMA pages that time out from GitHub Actions", async () => {
    const url = "https://www.fema.gov/openfema-data-page/nfip-redacted-claims-v3";
    const fetchImpl = vi.fn().mockRejectedValue(new Error("This operation was aborted"));
    await expect(
      checkUrl(url, {
        fetchImpl: fetchImpl as typeof fetch,
        today: new Date("2026-09-07T00:00:00Z"),
      }),
    ).resolves.toEqual({
      ok: true,
      messages: [],
      warnings: [
        `${url} aborted; allowed until 2026-12-06: OpenFEMA dataset pages time out or return 503 from GitHub Actions; reconfirmed 2026-09-07`,
      ],
    });
  });

  it("accepts the first GET response", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    await expect(
      checkUrl("https://example.com", { fetchImpl: fetchImpl as typeof fetch }),
    ).resolves.toEqual({ ok: true, messages: [] });
  });

  it("uses one retry delay before reporting a transient HTTP failure", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValue(new Response(null, { status: 503 }));
    const delay = vi.fn().mockResolvedValue(undefined);

    await expect(
      checkUrl("https://example.com/busy", {
        fetchImpl: fetchImpl as typeof fetch,
        delay,
      }),
    ).resolves.toEqual({
      ok: false,
      messages: ["https://example.com/busy returned HTTP 503"],
    });
    expect(delay.mock.calls).toEqual([[250]]);
  });

  it("reports Error and non-Error network failures", async () => {
    const errorFetch = vi.fn().mockRejectedValue(new Error("offline"));
    const textFetch = vi.fn().mockRejectedValue("no route");
    const delay = vi.fn().mockResolvedValue(undefined);

    await expect(
      checkUrl("https://example.com", {
        fetchImpl: errorFetch as typeof fetch,
        delay,
      }),
    ).resolves.toEqual({
      ok: false,
      messages: ["GET https://example.com: offline"],
    });
    await expect(
      checkUrl("https://example.com", {
        fetchImpl: textFetch as typeof fetch,
        delay,
      }),
    ).resolves.toEqual({
      ok: false,
      messages: ["GET https://example.com: no route"],
    });
  });

  it("ignores response-body cancellation failures", async () => {
    const response = {
      status: 204,
      body: { cancel: vi.fn().mockRejectedValue(new Error("already closed")) },
    } as unknown as Response;
    const fetchImpl = vi.fn().mockResolvedValue(response);
    await expect(
      checkUrl("https://example.com", { fetchImpl: fetchImpl as typeof fetch }),
    ).resolves.toEqual({ ok: true, messages: [] });
  });

  it("uses the global fetch and default delay", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchImpl);
    const result = checkUrl("https://example.com");
    await vi.advanceTimersByTimeAsync(250);
    await expect(result).resolves.toEqual({ ok: true, messages: [] });
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("aborts requests that exceed the timeout", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn((_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      }),
    );
    const pending = checkUrl("https://example.com/slow", {
      fetchImpl: fetchImpl as typeof fetch,
      delay: vi.fn().mockResolvedValue(undefined),
    });
    for (let attempt = 0; attempt < URL_RETRY_DELAYS_MS.length + 2; attempt++) {
      await vi.advanceTimersByTimeAsync(10_000);
    }
    await expect(pending).resolves.toEqual({
      ok: false,
      messages: ["GET https://example.com/slow: aborted"],
    });
    vi.useRealTimers();
  });

  it("keeps the timeout active while reading the response body", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn().mockImplementation(() =>
      Promise.resolve(pageResponse(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("Expected"));
          },
        }),
        "https://example.com/slow-body",
      )),
    );
    const pending = checkUrl("https://example.com/slow-body", {
      fetchImpl: fetchImpl as typeof fetch,
      expectedMarker: "Expected page marker",
      timeoutMs: 5,
      delay: vi.fn().mockResolvedValue(undefined),
    });
    await vi.advanceTimersByTimeAsync(10);
    await expect(pending).resolves.toEqual({
      ok: false,
      messages: [
        "GET https://example.com/slow-body: This operation was aborted",
      ],
    });
    vi.useRealTimers();
  });

  it("reports Error and non-Error failures while reading the response body", async () => {
    for (const failure of [new Error("stream failed"), "stream failed"]) {
      const response = pageResponse("Expected", "https://example.com/read-error");
      Object.defineProperty(response, "body", {
        get() {
          throw failure;
        },
      });
      await expect(
        checkUrl("https://example.com/read-error", {
          fetchImpl: vi.fn().mockResolvedValue(response) as typeof fetch,
          expectedMarker: "Expected page marker",
          delay: vi.fn().mockResolvedValue(undefined),
        }),
      ).resolves.toEqual({
        ok: false,
        messages: ["GET https://example.com/read-error: stream failed"],
      });
    }
  });

  it("does not retry a permanent GET failure", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));

    await expect(
      checkUrl("https://example.com/missing", {
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).resolves.toEqual({
      ok: false,
      messages: ["https://example.com/missing returned HTTP 404"],
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe("validateDatasetUrls", () => {
  it("keeps the catalog worst-case retry budget below the maintenance job timeout", () => {
    const datasets = getAllDatasets();
    const jobs = new Set(datasets.flatMap((dataset) => [
      JSON.stringify([dataset.url, dataset.url_checks.source_marker]),
      JSON.stringify([dataset.license_url, dataset.url_checks.license_marker]),
    ]));
    const attempts = URL_RETRY_DELAYS_MS.length + 1;
    const perJobMs =
      attempts * URL_CHECK_TIMEOUT_MS +
      URL_RETRY_DELAYS_MS.reduce((total, delay) => total + delay, 0);
    const worstCaseMs =
      Math.ceil(jobs.size / URL_CHECK_CONCURRENCY) * perJobMs;
    expect(worstCaseMs).toBeLessThan(15 * 60_000);
  });

  it("uses page markers with the default checker", async () => {
    const dataset = {
      id: "one",
      url: "https://example.com/one",
      license_url: "https://example.com/license",
      url_checks: { source_marker: "Dataset One", license_marker: "Terms One" },
    } as Dataset;
    const fetchImpl = vi.fn((input: string | URL | Request, init?: RequestInit) => {
      expect(init).toHaveProperty("dispatcher");
      const url = String(input);
      const marker = url.endsWith("license") ? "Terms One" : "Dataset One";
      return Promise.resolve(pageResponse(marker, url));
    });
    vi.stubGlobal("fetch", fetchImpl);

    await expect(
      validateDatasetUrls([dataset], { resolveHost: publicResolver }),
    ).resolves.toEqual({
      errors: new Map(),
      warnings: new Map(),
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it("handles an empty catalog and normalizes zero concurrency", async () => {
    await expect(validateDatasetUrls([])).resolves.toEqual({
      errors: new Map(),
      warnings: new Map(),
    });
    const checker = vi.fn().mockResolvedValue({ ok: true, messages: [] });
    const dataset = {
      id: "one",
      url: "https://example.com/one",
      license_url: "https://example.com/license",
      url_checks: { source_marker: "One", license_marker: "License" },
    } as Dataset;
    await expect(
      validateDatasetUrls([dataset], { checker, concurrency: 0 }),
    ).resolves.toEqual({ errors: new Map(), warnings: new Map() });
    expect(checker).toHaveBeenCalledTimes(2);
  });
  it("checks each unique current-catalog URL and marker pair once", async () => {
    const datasets = getAllDatasets();
    const uniquePageCheckCount = new Set(
      datasets.flatMap((dataset) => [
        JSON.stringify([dataset.url, dataset.url_checks.source_marker]),
        JSON.stringify([
          dataset.license_url,
          dataset.url_checks.license_marker,
        ]),
      ]),
    ).size;
    const calls: Array<[string, string]> = [];
    const result = await validateDatasetUrls(datasets, {
      checker: async (url, marker) => {
        calls.push([url, marker]);
        return { ok: true, messages: [] };
      },
    });

    expect(calls).toHaveLength(uniquePageCheckCount);
    expect(new Set(calls.map((call) => JSON.stringify(call))).size).toBe(
      uniquePageCheckCount,
    );
    expect(calls.every(([, marker]) => marker.length > 0)).toBe(true);
    expect(result).toEqual({ errors: new Map(), warnings: new Map() });
  });

  it("checks shared URLs once with bounded concurrency and attributes failures", async () => {
    const datasets = [
      {
        id: "one",
        url: "https://example.com/one",
        license_url: "https://example.com/license",
        url_checks: { source_marker: "One", license_marker: "Terms" },
      },
      {
        id: "two",
        url: "https://example.com/two",
        license_url: "https://example.com/license",
        url_checks: { source_marker: "Two", license_marker: "Terms" },
      },
    ] as Dataset[];
    const calls: string[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const checker = async (url: string) => {
      calls.push(url);
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight -= 1;
      return url.endsWith("license")
        ? { ok: false, messages: ["license unavailable"] }
        : { ok: true, messages: [] };
    };

    const result = await validateDatasetUrls(datasets, {
      checker,
      concurrency: 2,
    });

    expect(new Set(calls)).toEqual(
      new Set([
        "https://example.com/one",
        "https://example.com/two",
        "https://example.com/license",
      ]),
    );
    expect(calls).toHaveLength(3);
    expect(maxInFlight).toBe(2);
    expect(result.errors).toEqual(
      new Map([
        ["one.yaml", ["license unavailable"]],
        ["two.yaml", ["license unavailable"]],
      ]),
    );
    expect(result.warnings).toEqual(new Map());
  });

  it("attributes URL warnings to every owning dataset", async () => {
    const dataset = {
      id: "one",
      url: "https://example.com/shared",
      license_url: "https://example.com/shared",
      url_checks: { source_marker: "Shared", license_marker: "Shared" },
    } as Dataset;
    const result = await validateDatasetUrls([dataset], {
      checker: async () => ({
        ok: true,
        messages: [],
        warnings: ["protected endpoint"],
      }),
    });

    expect(result).toEqual({
      errors: new Map(),
      warnings: new Map([["one.yaml", ["protected endpoint"]]]),
    });
  });
});

describe("exceptionExpiryWarnings", () => {
  it("warns within the 14-day window and ignores distant or expired dates", () => {
    expect(EXCEPTION_WARNING_DAYS).toBe(14);
    expect(listUrlExceptions().length).toBeGreaterThan(0);
    expect(listUrlExceptions()[0]).toEqual(
      expect.objectContaining({
        url: expect.stringMatching(/^https:/),
        expires: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        reason: expect.any(String),
      }),
    );
    expect(exceptionExpiryWarnings(new Date("2026-08-10T00:00:00Z"))).toEqual([]);
    expect(exceptionExpiryWarnings(new Date("2026-10-27T00:00:00Z"))).toEqual([]);
    const soon = exceptionExpiryWarnings(new Date("2026-10-28T00:00:00Z"));
    expect(soon.length).toBeGreaterThan(0);
    expect(soon.some((warning) => warning.includes("2026-11-11"))).toBe(true);
    expect(soon.some((warning) => warning.includes("reconfirm or remove"))).toBe(true);
    const expired = exceptionExpiryWarnings(new Date("2026-11-12T00:00:00Z"));
    expect(expired.every((warning) => !warning.includes("2026-11-11"))).toBe(true);
    expect(expired.some((warning) => warning.includes("2026-11-13"))).toBe(true);
  });
});

describe("pinned agent reuse", () => {
  it("reuses one dispatcher for sequential same-host checks", async () => {
    const agents = new Map();
    const dispatchers: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string | URL | Request, init?: RequestInit) => {
        dispatchers.push(init && "dispatcher" in init ? init.dispatcher : undefined);
        const url = String(input);
        return Promise.resolve(pageResponse("Expected page", url));
      }),
    );

    await expect(
      checkUrl("https://example.com/one", {
        agents,
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({ ok: true, messages: [] });
    await expect(
      checkUrl("https://example.com/two", {
        agents,
        expectedMarker: "Expected page",
      }),
    ).resolves.toEqual({ ok: true, messages: [] });

    expect(dispatchers).toHaveLength(2);
    expect(dispatchers[0]).toBeDefined();
    expect(dispatchers[0]).toBe(dispatchers[1]);
    expect(agents.size).toBe(1);
    await closePinnedAgents(agents);
    vi.unstubAllGlobals();
  });
});
