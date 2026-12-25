import { createPageHeaderBlock, createWelcomeBlocks } from "../../shared/welcomeBlocks";
import type { Block } from "../store/types";
import { sameComponentContents } from "./sharedComponents";

/** Never classify a page by a heading or a project name alone. Ignore generated IDs only. */
export function pageStarter(blocks: Block[], projectName: string, pageTitle: string) {
  if (!blocks.length) return "empty";
  if (blocks.length === 1 && sameComponentContents(blocks[0], createPageHeaderBlock(pageTitle)[0])) return "header";
  if (blocks.length < 2 || blocks.length > 3 || (blocks[2] && blocks[2].type !== "footer")) return "custom";
  const [welcome, tips] = createWelcomeBlocks(projectName);
  return sameComponentContents(blocks[0], welcome) && sameComponentContents(blocks[1], tips) ? "welcome" : "custom";
}
