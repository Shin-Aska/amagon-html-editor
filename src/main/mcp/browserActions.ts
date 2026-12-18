import type { BrowserStep } from "../../shared/editor/tools";

export type DomStep = Exclude<BrowserStep, { action: "assert_page" }>;
export type DomResult = { passed: boolean; message?: string; href?: string; count?: number };

// These functions run in Chromium's isolated world, with no preload and no Node.
// Keep them self-contained. Only JSON arguments cross that boundary.
export function actOnDocument(step: DomStep): DomResult {
  const fail = (message: string): DomResult => ({ passed: false, message });
  const ok = { passed: true };
  const visible = (el: Element) => el.getClientRects().length > 0 &&
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  let matches: NodeListOf<Element>;
  try { matches = document.querySelectorAll(step.selector); }
  catch { return fail("Invalid CSS selector."); }
  if (step.action === "assert_count") {
    return matches.length === step.count ? { ...ok, count: matches.length }
      : { ...fail("Element count did not match."), count: matches.length };
  }
  if (step.index === undefined && matches.length > 1) return fail("Selector matched several elements. Specify index.");
  const el = matches[step.index ?? 0];
  if (step.action === "assert_hidden") return !el || !visible(el) ? ok : fail("Element is still visible.");
  if (!(el instanceof HTMLElement)) return fail("No matching HTML element.");
  if (step.action === "assert_attribute") {
    return el.getAttribute(step.attribute) === step.value ? ok : fail("Attribute did not match.");
  }
  if (!visible(el)) return fail("Element is not visible.");
  if (step.action === "assert_visible") return ok;
  if (step.action === "assert_no_overflow") {
    const overflow = el.scrollWidth - el.clientWidth;
    return overflow <= 1 ? ok : fail(`Content overflows horizontally by ${overflow}px.`);
  }
  if (step.action === "assert_text") {
    const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
    return normalize(step.text) && normalize(el.innerText).includes(normalize(step.text)) ? ok : fail("Expected text was not visible.");
  }
  if (el instanceof HTMLInputElement && ["file", "password", "hidden"].includes(el.type)) {
    return fail("This input type cannot be tested.");
  }
  if (step.action === "assert_value") {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) {
      return fail("Choose an input, select or textarea.");
    }
    return el.value === step.value ? ok : fail("Control value did not match.");
  }
  if (el.matches(":disabled") || el.closest("[inert], [aria-disabled=true]")) return fail("Control is disabled.");
  el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  // HTMLElement.click() alone can operate a control behind an open menu or
  // overlay. Require a point the visitor can actually reach in this viewport.
  const reachable = Array.from(el.getClientRects()).some(rect => {
    const left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
    const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
    if (left >= right || top >= bottom) return false;
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return hit !== null && el.contains(hit);
  });
  if (!reachable) return fail("Another element covers this control or it is outside the viewport.");
  if (step.action === "click") {
    const control = el.closest("label")?.control ?? el.closest("input,button");
    if (control instanceof HTMLInputElement && ["file", "password", "image", "color", "submit"].includes(control.type) ||
        control instanceof HTMLButtonElement && control.type === "submit" && control.form) {
      return fail("File pickers, private inputs and form submission are disabled.");
    }
    const link = el.closest("a[href]");
    if (link?.hasAttribute("download")) return fail("Downloads are disabled.");
    if (link && !link.hasAttribute("data-bs-toggle")) {
      // The caller resolves the destination against the shared project's own
      // pages. Never let Chromium follow a URL supplied by the document.
      return { ...ok, href: link.getAttribute("href") ?? "" };
    }
    if (link) link.addEventListener("click", event => event.preventDefault(), { once: true });
    el.focus({ preventScroll: true });
    el.click();
    return ok;
  }
  if (step.action === "fill") {
    if (!(el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement &&
        ["text", "email", "url", "tel", "search", "number", "date", "time"].includes(el.type))) || el.readOnly) {
      return fail("Choose an editable text, number, date or time field.");
    }
  } else if (step.action === "select") {
    if (!(el instanceof HTMLSelectElement) || !Array.from(el.options).some(o => !o.matches(":disabled") && o.value === step.value)) {
      return fail("Choose an available select option by value.");
    }
  } else return fail("Unsupported browser action.");
  el.focus({ preventScroll: true });
  el.value = step.value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return el.value === step.value ? ok : fail("The control rejected this value.");
}

export function followFragment(fragment: string): DomResult {
  const target = fragment ? document.getElementById(fragment) : document.documentElement;
  if (!target) return { passed: false, message: "Link target is missing on the destination page." };
  location.hash = fragment;
  target.scrollIntoView({ block: "start", behavior: "instant" });
  return { passed: true };
}
