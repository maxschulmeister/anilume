import { defineProject } from "vitest/config";

export default defineProject({
  // The engine is slow (about 1 s for a palette with spread rules), and the projects run in parallel.
  test: { name: "engine", testTimeout: 30_000 },
});
