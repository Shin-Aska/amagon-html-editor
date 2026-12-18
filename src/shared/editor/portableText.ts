export function portableText(text: string) {
  return text
    .replace(/app-media:\/\/project-asset\/(?:[a-z0-9_-]+\/)?(?=assets\/)/gi, "")
    .replace(/(?:app-media:\/\/absolute\/|file:\/\/|\b[a-z]:[\\/]|\\\\[^\\/\s]+\\)[^"'<>\r\n)]*/gi, "[local path]")
    .replace(/(\bhttps?:\/\/)[^/@\s]+@/gi, "$1[redacted]@");
}
