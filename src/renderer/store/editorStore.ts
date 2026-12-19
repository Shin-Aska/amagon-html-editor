import {findBlockById, findBlockPath, removeBlockFromTree, insertBlockInTree, updateBlockInTree, isDescendantOf, isFormBlock, isInsideForm, containsForm} from '../editor/blockTree'
import {create} from 'zustand'
import {useAppSettingsStore} from './appSettingsStore'
import type {Block, BlockActionEffect, BlockAnimation, BlockHoverEffect, EditorActions, EditorState, HistoryEntry, HistoryChange} from './types'

// Callback registered by projectStore to sync blocks on tab exit (avoids circular import)
let _onExitTabEditMode: ((blocks: Block[]) => void) | null = null;

export function setOnExitTabEditModeCallback(cb: (blocks: Block[]) => void) {
    _onExitTabEditMode = cb
}

type LinkedEdit = { blocks: Block[]; change?: HistoryChange };
let planLinkedEdit: ((previous: Block[], next: Block[]) => LinkedEdit | null) | undefined;

// Registered by projectStore to avoid a circular import. Explicit MCP plans have already been reviewed.
export function setLinkedEditPlanner(plan: NonNullable<typeof planLinkedEdit>) {
    planLinkedEdit = plan
}

const MAX_HISTORY = 50;

// ─── Deep clone helper ───────────────────────────────────────────────────────

function cloneBlocks(blocks: Block[]): Block[] {
    return JSON.parse(JSON.stringify(blocks))
}

// ─── Store ───────────────────────────────────────────────────────────────────

type EditorStore = EditorState & EditorActions

function createHistoryEntry(blocks: Block[]): HistoryEntry {
    return {
        blocks: cloneBlocks(blocks),
        timestamp: Date.now()
    }
}

// Manual CSS or theme edits can supersede a reviewed change. Skip those stale
// steps without blocking older block edits or overwriting a user's later work.
export function historyTarget(state: EditorState, direction: 'undo' | 'redo') {
    const step = direction === 'undo' ? -1 : 1;
    for (let index = state.historyIndex + step; index >= 0 && index < state.history.length; index += step) {
        const change = state.history[direction === 'undo' ? index + 1 : index].change;
        if (change && change.current() !== (direction === 'undo' ? change.after : change.before)) {
            if (change.pageIds) return null; // Never cross a conflicting multi-page step.
            continue
        }
        return {index, change, blocks: state.history[index].blocks}
    }
    return null
}

export const useEditorStore = create<EditorStore>((set, get) => {
    // Push a snapshot onto the history stack, truncating any redo entries
    function pushHistory(currentBlocks: Block[]): { history: HistoryEntry[]; historyIndex: number } {
        const state = get();
        const newHistory = state.history.slice(0, state.historyIndex + 1);
        newHistory.push(createHistoryEntry(currentBlocks));

        // Cap at MAX_HISTORY
        if (newHistory.length > MAX_HISTORY) {
            newHistory.shift()
        }

        return {
            history: newHistory,
            historyIndex: newHistory.length - 1
        }
    }

    function blockStep(blocks: Block[], change?: HistoryChange | null): Partial<EditorState> {
        const state = get();
        if (change === undefined && planLinkedEdit && !state.activeTabEditBlockId) {
            const planned = planLinkedEdit(state.blocks, blocks);
            if (!planned) return state;
            blocks = planned.blocks;
            change = planned.change;
            change?.apply('redo')
        }
        const next = pushHistory(blocks);
        if (change) next.history[next.historyIndex].change = change;
        return {blocks, isDirty: true, ...next}
    }

    function moveHistory(direction: 'undo' | 'redo') {
        const target = historyTarget(get(), direction);
        if (!target) return;
        target.change?.apply(direction);
        if (target.change?.preserveCanvas) {
            set({historyIndex: target.index, isDirty: true});
            return
        }
        set({
            blocks: cloneBlocks(target.blocks),
            historyIndex: target.index,
            isDirty: true,
            selectedBlockId: null,
            hoveredBlockId: null
        })
    }

    // ─── Restore persisted theme preference ──────────────────────────────
    // The initial theme is now managed by appSettingsStore.
    // We default to 'dark' here; appSettingsStore will update it on load if needed.
    const initialTheme: 'light' | 'dark' = 'dark';

    return {
        // ─── Initial State ─────────────────────────────────────────────────
        blocks: [],
        selectedBlockId: null,
        hoveredBlockId: null,
        history: [createHistoryEntry([])],
        historyIndex: 0,
        isDirty: false,

        isDragging: false,
        isTypingCode: false,

        customCss: '',

        viewportMode: 'desktop',
        zoom: 100,
        theme: initialTheme,
        showLayoutOutlines: false,
        editorLayout: 'standard',
        clipboard: null,

        activeTabEditBlockId: null,
        activeTabIndex: null,
        pageBlocksBackup: null,

        // ─── Block Mutations ───────────────────────────────────────────────

        addBlock: (block, parentId = null, index = -1) => {
            set((state) => {
                // Prevent form-inside-form nesting
                if (isFormBlock(block) && isInsideForm(state.blocks, parentId)) {
                    return state
                }
                // Prevent adding a block that contains a form inside a form
                if (containsForm(block) && parentId && isInsideForm(state.blocks, parentId)) {
                    return state
                }
                // Prevent adding any block inside a form if it contains a nested form
                if (parentId) {
                    const parent = findBlockById(state.blocks, parentId);
                    if (parent && isFormBlock(parent) && containsForm(block)) {
                        return state
                    }
                }

                const idx = index < 0 ? (parentId ? (findBlockById(state.blocks, parentId)?.children.length ?? 0) : state.blocks.length) : index;
                const newBlocks = insertBlockInTree(state.blocks, block, parentId, idx);
                return blockStep(newBlocks)
            })
        },

        updateBlock: (id, patch: Partial<Omit<Block, 'id' | 'children' | 'props' | 'styles' | 'animation' | 'hoverEffect' | 'actionEffect'>> & {
            props?: Record<string, unknown>;
            styles?: Record<string, string | undefined>;
            animation?: BlockAnimation | undefined;
            hoverEffect?: BlockHoverEffect | undefined;
            actionEffect?: BlockActionEffect | undefined
        }) => {
            set((state) => {
                const newBlocks = updateBlockInTree(state.blocks, id, patch);
                return blockStep(newBlocks)
            })
        },

        moveBlock: (id, newParentId, newIndex) => {
            set((state) => {
                // Prevent moving a block into its own descendant
                if (newParentId && isDescendantOf(state.blocks, id, newParentId)) {
                    return state
                }

                // Prevent form-inside-form nesting on move
                const movingBlock = findBlockById(state.blocks, id);
                if (movingBlock) {
                    if (isFormBlock(movingBlock) && isInsideForm(state.blocks, newParentId)) {
                        return state
                    }
                    if (containsForm(movingBlock) && newParentId && isInsideForm(state.blocks, newParentId)) {
                        return state
                    }
                    if (newParentId) {
                        const parent = findBlockById(state.blocks, newParentId);
                        if (parent && isFormBlock(parent) && containsForm(movingBlock)) {
                            return state
                        }
                    }
                }

                const {tree, removed} = removeBlockFromTree(state.blocks, id);
                if (!removed) return state;

                const newBlocks = insertBlockInTree(tree, removed, newParentId, newIndex);
                return blockStep(newBlocks)
            })
        },

        removeBlock: (id) => {
            set((state) => {
                const {tree} = removeBlockFromTree(state.blocks, id);
                const newSelectedId = state.selectedBlockId === id ? null : state.selectedBlockId;
                return {
                    selectedBlockId: newSelectedId,
                    ...blockStep(tree)
                }
            })
        },

        setIsDragging: (value) => {
            set({isDragging: value})
        },

        setIsTypingCode: (value) => {
            set({isTypingCode: value})
        },

        setCustomCss: (css) => {
            set({customCss: css})
        },

        setViewportMode: (mode) => {
            set({viewportMode: mode})
        },

        setZoom: (zoom) => {
            set({zoom: Math.max(25, Math.min(200, zoom))})
        },

        setTheme: (theme) => {
            set({theme});
            useAppSettingsStore.getState().setTheme(theme)
        },

        setLayoutOutlines: (show) => {
            set({showLayoutOutlines: show})
        },

        setEditorLayout: (layout) => {
            set({editorLayout: layout});
            useAppSettingsStore.getState().setDefaultLayout(layout)
        },

        setClipboard: (block) => {
            set({clipboard: block})
        },

        setPageBlocks: (blocks, change) => {
            set(() => {
                const newBlocks = cloneBlocks(blocks);
                return {
                    selectedBlockId: null,
                    hoveredBlockId: null,
                    ...blockStep(newBlocks, change)
                }
            })
        },

        loadPageBlocks: (blocks) => {
            set((state) => {
                const newBlocks = cloneBlocks(blocks);
                return {
                    blocks: newBlocks,
                    selectedBlockId: null,
                    hoveredBlockId: null,
                    activeTabEditBlockId: null,
                    activeTabIndex: null,
                    pageBlocksBackup: null,
                    // Do not mark dirty on page load/switch
                    isDirty: state.isDirty,
                    // Reset history for the newly loaded page
                    history: [createHistoryEntry(newBlocks)],
                    historyIndex: 0
                }
            })
        },

        markDirty: () => {
            set({isDirty: true})
        },

        markSaved: () => {
            set({isDirty: false})
        },

        // ─── Selection ─────────────────────────────────────────────────────

        selectBlock: (id) => {
            set({selectedBlockId: id})
        },

        hoverBlock: (id) => {
            set({hoveredBlockId: id})
        },

        // ─── History ───────────────────────────────────────────────────────

        recordHistoryChange: (change) => {
            const next = pushHistory(get().blocks);
            next.history[next.historyIndex].change = change;
            set({...next, isDirty: true})
        },

        undo: () => moveHistory('undo'),
        redo: () => moveHistory('redo'),

        // ─── Utility ───────────────────────────────────────────────────────

        getBlockById: (id) => {
            return findBlockById(get().blocks, id)
        },

        getBlockPath: (id) => {
            return findBlockPath(get().blocks, id) ?? []
        },

        getFullBlocks: () => {
            const state = get();
            if (!state.activeTabEditBlockId || !state.pageBlocksBackup || state.activeTabIndex === null) {
                return state.blocks
            }

            // We are in tab edit mode, merge current blocks back into the backup tree
            const fullTree = cloneBlocks(state.pageBlocksBackup);
            const tabBlock = findBlockById(fullTree, state.activeTabEditBlockId);
            if (tabBlock && Array.isArray(tabBlock.props.tabs)) {
                const tabs = tabBlock.props.tabs as any[];
                if (tabs[state.activeTabIndex]) {
                    tabs[state.activeTabIndex] = {
                        ...tabs[state.activeTabIndex],
                        blocks: cloneBlocks(state.blocks)
                    }
                }
            }
            return fullTree
        },

        enterTabEditMode: (blockId, tabIndex) => {
            set((state) => {
                if (state.activeTabEditBlockId) return state; // Already in edit mode

                const tabBlock = findBlockById(state.blocks, blockId);
                if (!tabBlock || !Array.isArray(tabBlock.props.tabs)) return state;

                const tabs = tabBlock.props.tabs as any[];
                const targetTab = tabs[tabIndex];
                if (!targetTab) return state;

                // Initialize blocks if they don't exist
                let tabBlocks: Block[] = targetTab.blocks || [];
                if (tabBlocks.length === 0 && targetTab.content) {
                    tabBlocks = [
                        {
                            id: `${blockId}-tab-${tabIndex}-p`,
                            type: 'paragraph',
                            props: {text: targetTab.content, editable: true},
                            styles: {},
                            classes: [],
                            children: []
                        }
                    ]
                }

                return {
                    pageBlocksBackup: cloneBlocks(state.blocks),
                    activeTabEditBlockId: blockId,
                    activeTabIndex: tabIndex,
                    blocks: cloneBlocks(tabBlocks),
                    selectedBlockId: null,
                    hoveredBlockId: null,
                    history: [createHistoryEntry(tabBlocks)],
                    historyIndex: 0
                }
            })
        },

        exitTabEditMode: () => {
            // Compute the merged full tree BEFORE clearing state
            const currentState = get();
            if (!currentState.activeTabEditBlockId || !currentState.pageBlocksBackup || currentState.activeTabIndex === null) {
                return
            }

            const fullTree = currentState.getFullBlocks();

            // Immediately push merged tree to projectStore via callback so any
            // subsequent loadPageBlocks call reads the correct blocks, not a stale snapshot
            _onExitTabEditMode?.(fullTree);

            set({
                blocks: fullTree,
                pageBlocksBackup: null,
                activeTabEditBlockId: null,
                activeTabIndex: null,
                selectedBlockId: null,
                hoveredBlockId: null,
                isDirty: true,
                history: [createHistoryEntry(fullTree)],
                historyIndex: 0
            })
        }
    }
});

// Keep toolbar/canvas mode in sync when changed from App Settings or loaded at startup.
useAppSettingsStore.subscribe((next, previous) => {
    if (next.theme !== previous.theme) useEditorStore.setState({theme: next.theme})
});
