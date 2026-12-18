import { test, expect } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { launchPortableEditor, stopPortableEditor } from "./portableEditorHarness";

test("bundled stylesheets and fonts work through a fast preview shutdown", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-framework-"));
  const harness = await launchPortableEditor(root);
  const { page } = harness;
  const css = "app-framework://asset/bootstrap/5.3.8/css/bootstrap.min.css";
  try {
    await expect(page.getByRole("button", { name: /New Project/ })).toBeVisible();
    const assets = await page.evaluate(async (url) => {
      const response = await fetch(url);
      const face = await new FontFace("icons", "url(app-framework://asset/bootstrap-icons/1.13.2/fonts/bootstrap-icons.woff2)").load();
      return {
        status: response.status,
        css: response.headers.get("content-type")?.split(";")[0],
        button: (await response.text()).includes(".btn-primary"),
        font: face.status,
      };
    }, css);
    expect(assets).toEqual({ status: 200, css: "text/css", button: true, font: "loaded" });
    expect(harness.pageErrors).toEqual([]);

    // Leave independent CSS requests in flight, as when recent project
    // thumbnails mount just before the user quits the editor.
    await page.evaluate((url) => {
      for (let i = 0; i < 8; i++) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = url + "?thumbnail=" + i;
        document.head.appendChild(link);
      }
    }, css);
  } finally {
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});
