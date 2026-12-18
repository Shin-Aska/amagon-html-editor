import type {Block, BlockActionEffect, BlockAnimation, BlockHoverEffect} from '../store/types'

export function findBlockById(blocks: Block[], id: string): Block | null {
    for (const block of blocks) {
        if (block.id === id) return block;
        const found = findBlockById(block.children, id);
        if (found) return found
    }
    return null
}

export function findBlockPath(blocks: Block[], id: string, path: string[] = []): string[] | null {
    for (const block of blocks) {
        if (block.id === id) return [...path, block.id];
        const found = findBlockPath(block.children, id, [...path, block.id]);
        if (found) return found
    }
    return null
}

export function removeBlockFromTree(blocks: Block[], id: string): { tree: Block[]; removed: Block | null } {
    let removed: Block | null = null;

    const filter = (items: Block[]): Block[] => {
        return items.reduce<Block[]>((acc, block) => {
            if (block.id === id) {
                removed = block;
                return acc
            }
            acc.push({...block, children: filter(block.children)});
            return acc
        }, [])
    };

    return {tree: filter(blocks), removed}
}

export function insertBlockInTree(
    blocks: Block[],
    block: Block,
    parentId: string | null,
    index: number
): Block[] {
    if (parentId === null) {
        const newBlocks = [...blocks];
        const clampedIndex = Math.max(0, Math.min(index, newBlocks.length));
        newBlocks.splice(clampedIndex, 0, block);
        return newBlocks
    }

    return blocks.map((b) => {
        if (b.id === parentId) {
            const newChildren = [...b.children];
            const clampedIndex = Math.max(0, Math.min(index, newChildren.length));
            newChildren.splice(clampedIndex, 0, block);
            return {...b, children: newChildren}
        }
        return {...b, children: insertBlockInTree(b.children, block, parentId, index)}
    })
}

const BUTTON_VARIANT_CLASSES = new Set([
    'btn-primary',
    'btn-secondary',
    'btn-success',
    'btn-danger',
    'btn-warning',
    'btn-info',
    'btn-light',
    'btn-dark',
    'btn-link'
]);

const BUTTON_SIZE_CLASSES = new Set(['btn-sm', 'btn-lg']);

function syncButtonClasses(
    block: Block,
    propPatch: Record<string, unknown> | undefined,
    nextProps: Record<string, unknown>,
    nextClasses: string[]
): string[] {
    if (block.type !== 'button') return nextClasses;

    const updatesVariant = !!propPatch && Object.prototype.hasOwnProperty.call(propPatch, 'variant');
    const updatesSize = !!propPatch && Object.prototype.hasOwnProperty.call(propPatch, 'size');

    const classes = nextClasses.filter((cls) => {
        return !(
            (updatesVariant && BUTTON_VARIANT_CLASSES.has(cls)) ||
            (updatesSize && BUTTON_SIZE_CLASSES.has(cls))
        )
    });

    const variant = updatesVariant && typeof nextProps.variant === 'string' ? nextProps.variant.trim() : '';
    const size = updatesSize && typeof nextProps.size === 'string' ? nextProps.size.trim() : '';

    if (variant) classes.push(variant);
    if (size) classes.push(size);

    return classes
}

export function updateBlockInTree(
    blocks: Block[],
    id: string,
    patch: Partial<Omit<Block, 'id' | 'children' | 'props' | 'styles' | 'animation' | 'hoverEffect' | 'actionEffect'>> & {
        props?: Record<string, unknown>;
        styles?: Record<string, string | undefined>;
        animation?: BlockAnimation | undefined;
        hoverEffect?: BlockHoverEffect | undefined;
        actionEffect?: BlockActionEffect | undefined
    }
): Block[] {
    return blocks.map((block) => {
        if (block.id === id) {
            const newProps = patch.props ? {...block.props, ...patch.props} : block.props;
            const newStyles = patch.styles ? {...block.styles, ...patch.styles} : block.styles;

            if (patch.props) {
                for (const key in newProps) {
                    if (newProps[key] === undefined) delete newProps[key]
                }
            }

            if (patch.styles) {
                for (const key in newStyles) {
                    if (newStyles[key] === undefined) delete newStyles[key]
                }
            }

            const newClasses = syncButtonClasses(
                block,
                patch.props,
                newProps as Record<string, unknown>,
                patch.classes ? [...patch.classes] : [...block.classes]
            );

            return {
                ...block,
                ...patch,
                props: newProps as Record<string, unknown>,
                styles: newStyles as Record<string, string>,
                classes: newClasses
            }
        }
        return {...block, children: updateBlockInTree(block.children, id, patch)}
    })
}

export function isDescendantOf(blocks: Block[], ancestorId: string, descendantId: string): boolean {
    const ancestor = findBlockById(blocks, ancestorId);
    if (!ancestor) return false;
    return findBlockById(ancestor.children, descendantId) !== null
}

// ─── Form nesting prevention helpers ─────────────────────────────────────────

export function isFormBlock(block: Block): boolean {
    return block.type === 'form' || (block.type === 'container' && block.props.isForm === true)
}

export function isInsideForm(blocks: Block[], parentId: string | null): boolean {
    if (!parentId) return false;
    const path = findBlockPath(blocks, parentId);
    if (!path) return false;
    for (const id of path) {
        const b = findBlockById(blocks, id);
        if (b && isFormBlock(b)) return true
    }
    return false
}

export function containsForm(block: Block): boolean {
    if (isFormBlock(block)) return true;
    for (const child of block.children) {
        if (containsForm(child)) return true
    }
    return false
}
