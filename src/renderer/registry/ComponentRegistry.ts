import type {ReactNode} from 'react'
import type {WidgetType} from '../../shared/editor/widgetTypes'

export type PropType =
    | 'text'
    | 'textarea'
    | 'number'
    | 'boolean'
    | 'select'
    | 'color'
    | 'font-picker'
    | 'image'
    | 'video'
    | 'carousel'
    | 'icon'
    | 'measurement' // e.g. "10px", "1rem"
    | 'array' // for lists
    | 'combobox' // editable dropdown with suggestions
    | 'multi-combobox' // multi-select dropdown with checkboxes
    | 'sortable-list'
    | 'url' // URL input with page suggestions
    | 'object' // For structured key-value pairs

export interface PropSchema {
    type: PropType
    label: string
    description?: string
    default?: any
    options?: { label: string; value: string | number | boolean }[] // for select
    min?: number
    max?: number
    step?: number
    group?: string // for grouping in inspector
    tab?: 'content' | 'design' | 'advanced'
    visibleWhen?: {prop: string; equals?: string | number | boolean}
    dataSource?: string // for combobox: e.g. 'tags' to pull options from project tags
}

export interface BlockDefinition {
    type: string
    label: string
    category: string
    icon?: ReactNode | string
    description?: string
    defaultProps?: Record<string, unknown>
    defaultClasses?: string[]
    defaultStyles?: Record<string, string>
    defaultChildren?: any[] // Simplified for now
    propsSchema: Record<string, PropSchema>
    widget?: WidgetType
}

export function buildDefaultBlockProps(definition: BlockDefinition): Record<string, unknown> {
    const props: Record<string, unknown> = {};

    Object.entries(definition.propsSchema).forEach(([key, schema]) => {
        if (schema.default !== undefined) {
            props[key] = schema.default
        }
    });

    if (definition.defaultProps) {
        Object.assign(props, definition.defaultProps)
    }

    return props
}

class ComponentRegistry {
    private definitions: Map<string, BlockDefinition> = new Map();
    private projectDefinitions = new Map<string, BlockDefinition>();
    private projectVersion = 0;

    get widgetVersion(): number {
        return this.projectVersion
    }

    register(definition: BlockDefinition): void {
        if (this.definitions.has(definition.type)) {
            console.warn(`Block type "${definition.type}" is already registered. Overwriting.`)
        }
        this.definitions.set(definition.type, definition);
    }

    /** Swap the project library as a unit so definitions never leak between projects. */
    setProjectWidgets(widgets: readonly WidgetType[]): void {
        this.projectVersion++
        this.projectDefinitions.clear()
        for (const widget of widgets) {
            if (this.definitions.has(widget.type)) continue
            const {type, label, props, classes, styles} = widget
            this.projectDefinitions.set(type, {
                type, label, category: 'Project widgets', widget,
                propsSchema: props, defaultClasses: classes, defaultStyles: styles,
            })
        }
    }

    get(type: string): BlockDefinition | undefined {
        return this.definitions.get(type) ?? this.projectDefinitions.get(type)
    }

    getAll(): BlockDefinition[] {
        return [...this.definitions.values(), ...this.projectDefinitions.values()]
    }

    getByCategory(category: string): BlockDefinition[] {
        return this.getAll().filter((def) => def.category === category)
    }

    getCategories(): string[] {
        return [...new Set(this.getAll().map(definition => definition.category))]
    }
}

export const componentRegistry = new ComponentRegistry();
