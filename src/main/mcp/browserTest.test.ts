// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { resolveProjectLink } from "./browserTest";

vi.mock("electron", () => ({ app: {}, BrowserWindow: vi.fn(), session: {} }));

describe("offline browser destinations", () => {
  const project = { pageId: "home", pages: [{ id: "home", slug: "index" }, { id: "schedule", slug: "program" }] };

  it("only resolves actual project pages and in-document anchors", () => {
    expect(resolveProjectLink(project, "#day%201")).toEqual({ pageId: "home", fragment: "day 1" });
    expect(resolveProjectLink(project, "./program.html#sat")).toEqual({ pageId: "schedule", fragment: "sat" });
    expect(resolveProjectLink(project, "index.html")).toEqual({ pageId: "home", fragment: "" });
  });

  it.each(["", "unknown.html", "https://example.org", "//example.org", "file:///tmp/test.html", "javascript:void(0)",
    "data:text/html,test", "../program.html", "/program.html", ".\\program.html", "program.html?next=other",
    "app-media://project-asset/assets/picture", "#bad%zz", "#file%3A%2F%2F%2Ftmp%2Fsecret", "#" + "x".repeat(257)])("never treats %s as a project page", href => {
    expect(resolveProjectLink(project, href)).toBeNull();
  });

  it("fails closed when a slug is ambiguous", () => {
    const pages = [...project.pages, { id: "two", slug: "program" }];
    expect(resolveProjectLink({ ...project, pages }, "program.html")).toBeNull();
  });
});
