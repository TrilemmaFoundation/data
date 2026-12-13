import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(root, dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(join(dir, name));
    return /\.(tsx|css)$/.test(name) ? [join(dir, name)] : [];
  });
}

const surfaceFiles = [...sourceFiles("src/app"), ...sourceFiles("src/components")];
const read = (file: string) => readFileSync(join(root, file), "utf8");

describe("brand v1.3 surfaces", () => {
  it("ships no shadows, glows or gradients in pages or components", () => {
    for (const file of surfaceFiles) {
      expect(read(file), relative(root, file)).not.toMatch(/shadow-\[|box-shadow|drop-shadow|gradient\(/);
    }
  });

  it("confines partner accents to the app identity tile", () => {
    const accentFiles = surfaceFiles.filter((file) => read(file).includes("--app-accent"));
    expect(accentFiles.sort()).toEqual(["src/app/globals.css", "src/components/AppIdentity.tsx"]);
    expect(read("src/app/globals.css")).toMatch(/\.app-mark \{[^}]*background: var\(--app-accent\)/);
  });

  it("keeps the gold fill on the primary button variant only", () => {
    const button = read("src/components/ui/button.tsx");
    expect(button).toMatch(/primary: "border-transparent bg-primary text-primary-foreground/);
    expect(button).toMatch(/secondary: "border-current bg-secondary/);
    expect(button).not.toMatch(/bg-primary\/\d/);
  });
});
