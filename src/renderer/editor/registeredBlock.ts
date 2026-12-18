import { buildDefaultBlockProps, componentRegistry } from "../registry/ComponentRegistry";
import { createBlock, type Block } from "../store/types";

type Child = Pick<Block, "type"> & Partial<Pick<Block, "props" | "classes" | "styles">> & { children?: Child[] };

function createChild(child: Child): Block {
  return createBlock(child.type, {
    props: { ...child.props },
    classes: [...(child.classes ?? [])],
    styles: { ...child.styles },
    children: child.children?.map(createChild) ?? [],
  });
}

/** Shared by drag and drop and external editing commands. Always assign fresh IDs. */
export function createRegisteredBlock(type: string): Block | null {
  const definition = componentRegistry.get(type);
  if (!definition) return null;
  return createChild({
    type, props: buildDefaultBlockProps(definition), classes: definition.defaultClasses,
    styles: definition.defaultStyles, children: definition.defaultChildren,
  });
}
