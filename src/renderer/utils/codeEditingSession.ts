/** Tiny bridge so page changes and saves can flush edits without importing Monaco. */
let flush: (() => void) | undefined;
let generation = 0;
const invalidPages = new Set<string>();

export function setInvalidHtmlDraft(pageId: string, invalid: boolean): void {
  if (invalid) invalidPages.add(pageId);
  else invalidPages.delete(pageId);
}

export function hasInvalidHtmlDraft(pageId: string | null): boolean {
  return pageId !== null && invalidPages.has(pageId);
}
export function registerCodeFlush(callback: () => void): () => void {
  flush = callback;
  return () => {
    if (flush === callback) flush = undefined;
  };
}
export function flushCodeEdits(): void {
  flush?.();
}
export function resetCodeSession(): void {
  flushCodeEdits();
  generation++;
  invalidPages.clear();
}
export function codeSessionGeneration(): number {
  return generation;
}
