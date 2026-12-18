// @vitest-environment node
import { expect, it } from "vitest";
import { tailwindPreviewStyles } from "./previewStyles";

it("compiles responsive utilities offline from class attributes alone", async () => {
  const css = await tailwindPreviewStyles(
    '<script>throw new Error("text-rose-400")</script><style>.x { color: secret }</style>' +
    '<main class="flex md:grid bg-blue-500">p-24</main>',
  );
  expect(css).toContain("display: flex");
  expect(css).toContain("display: grid");
  expect(css).toContain("min-width: 768px");
  expect(css).toContain(".bg-blue-500");
  expect(css).not.toMatch(/text-rose-400|secret|p-24/);
});
