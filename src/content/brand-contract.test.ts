import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

describe("brand contract", () => {
  it("keeps the Trilemma brand v1.3 colors and semantic wiring", () => {
    const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
    const tokens = readFileSync(join(root, "src/design/tokens.css"), "utf8").toLowerCase();
    for (const value of ["#101521", "#f6f5f0", "#e3b656", "#3c57f6", "#8e8ecd"]) {
      expect(tokens).toContain(value);
    }
    expect(css).toContain("--background: var(--tf-bg)");
    expect(css).toContain("--foreground: var(--tf-text)");
    expect(css).toContain("--primary: var(--tf-accent)");
    expect(css).toContain("--primary-foreground: var(--tf-on-accent)");
    expect(css).toContain("--input: var(--tf-border-control)");
    expect(css).toContain("--font-sans: var(--tf-font-body)");
    expect(css).toContain("--font-heading: var(--tf-font-display)");
    expect(tokens).toContain("--tf-action-primary-hover-foreground: var(--tf-indigo)");
  });

  it("keeps the canonical Foundation logo", () => {
    const logo = readFileSync(join(root, "public/foundation/logos/trilemma-foundation-logo-white.png"));
    expect(createHash("sha256").update(logo).digest("hex")).toBe(
      "d910377d98a8a7d4f7ce2d0e29f92bac6dea2be43fcf849fdfcb1e1c6655d29b",
    );
  });
});
