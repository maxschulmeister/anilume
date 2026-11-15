import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// An effect must return nothing or a cleanup function. An effect with an expression body returns the value of
// that expression: `useEffect(() => el.scrollIntoView())` returns a Promise in new browsers, and React then
// fails with "destroy is not a function" when the effect cleans up. So every effect has a block body.
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : /\.tsx?$/.test(entry.name) ? [path] : [];
  });

test("each effect has a block body", () => {
  const src = join(import.meta.dirname, "../src");
  const found = files(src).flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .flatMap((line, i) => (/use(Layout)?Effect\(\s*(async\s*)?\(\)\s*=>\s*[^{\s]/.test(line) ? [`${file.slice(src.length + 1)}:${i + 1}`] : [])),
  );
  expect(found).toEqual([]);
});
