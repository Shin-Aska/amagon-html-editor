import {useRef, useState, type CSSProperties} from 'react'
import {Ellipsis, LayoutGrid, List, Pin, PinOff, Search, X} from 'lucide-react'
import {getFrameworkTitle, type RecentProjectView} from './welcomeRecentModel'
import {readPreviews} from './recentPreviews'

type Props = {
    projects: RecentProjectView[]
    failedId?: string
    busy: boolean
    onOpen: (recent: RecentProjectView) => Promise<void>
    onRemove: (recent: RecentProjectView) => Promise<void>
}

const keyFor = (item: RecentProjectView) => item.source === 'electron' ? item.project.id : item.project.path
const pathFor = (item: RecentProjectView) => item.source === 'electron' ? item.project.displayPath : item.project.path
const preferencesKey = 'amagon.recent-view'

function preferences(projects: RecentProjectView[]) {
    const defaults = {list: false, pinned: [] as string[]}
    try {
        const stored = JSON.parse(localStorage.getItem(preferencesKey) ?? 'null')
        if (!stored) return defaults
        return {
            list: stored.list === true,
            pinned: Array.isArray(stored.pinned) ? projects.map(keyFor).filter(key => stored.pinned.includes(key)) : [],
        }
    } catch {
        return defaults
    }
}

// Older projects have no cached image. Give each a recognizable cover without loading its document.
function ProjectCover({name, image}: {name: string, image?: string}) {
    const seed = Array.from(name).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 0)
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
    return (
        <span aria-hidden="true" className="project-cover" style={{'--hue': seed % 360} as CSSProperties}>
            {image ? <img src={image} alt="" draggable={false}/> : <span className="cover-initials">{initials}</span>}
        </span>
    )
}

export function RecentProjects({projects, failedId, busy, onOpen, onRemove}: Props) {
    const [previews] = useState(readPreviews)
    const [{list, pinned}, setPreferences] = useState(() => preferences(projects))
    const [query, setQuery] = useState('')
    const [searching, setSearching] = useState(false)
    const [menu, setMenu] = useState<string | null>(null)
    const searchButton = useRef<HTMLButtonElement>(null)
    const update = (asList: boolean, pins = pinned) => {
        const next = {list: asList, pinned: pins}
        setPreferences(next)
        try {
            localStorage.setItem(preferencesKey, JSON.stringify(next))
        } catch {
            // Browsers may disable local storage. The current view still works.
        }
    }
    const closeSearch = () => {
        setQuery('')
        setSearching(false)
        searchButton.current?.focus()
    }
    const matching = projects.filter(item =>
        [item.project.name, pathFor(item), getFrameworkTitle(item.project.framework)]
            .some(text => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    ).sort((a, b) => Number(pinned.includes(keyFor(b))) - Number(pinned.includes(keyFor(a))))

    return (
        <section className="welcome-recent" aria-labelledby="recent-title">
            <div className="recent-header">
                <h2 id="recent-title">Recent projects</h2>
                <div className="recent-controls" data-tutorial="welcome-recents">
                    {searching && (
                        <label className="recent-search">
                            <Search size={15}/>
                            <input autoFocus aria-label="Search recent projects" placeholder="Find a project"
                                   value={query} onChange={e => setQuery(e.target.value)}
                                   onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); closeSearch() } }}/>
                        </label>
                    )}
                    <button type="button" ref={searchButton} aria-expanded={searching}
                            title={searching ? 'Close search' : 'Search recent projects'}
                            onClick={() => searching ? closeSearch() : setSearching(true)}>
                        {searching ? <X size={17}/> : <Search size={18}/>}
                    </button>
                    <span className="recent-divider"/>
                    <button type="button" title="Grid view" aria-pressed={!list} onClick={() => update(false)}>
                        <LayoutGrid size={17}/>
                    </button>
                    <button type="button" title="List view" aria-pressed={list} onClick={() => update(true)}>
                        <List size={18}/>
                    </button>
                </div>
            </div>
            <div className={`recent-list${list ? ' as-list' : ''}`}>
                {!matching.length && <div className="recent-empty" role="status">
                    No matching projects. <button type="button" onClick={closeSearch}>Clear search</button>
                </div>}
                {matching.map(recent => {
                    const key = keyFor(recent)
                    const path = pathFor(recent)
                    const {name, framework} = recent.project
                    const extension = recent.source === 'electron' && recent.project.kind === 'amg' ? '.amg' : '.json'
                    const filename = path.split(/[\\/]/).pop() || extension
                    const fileLabel = filename.toLowerCase() === (name + extension).toLowerCase() ? extension : filename
                    const failed = failedId === key
                    const isPinned = pinned.includes(key)
                    return (
                        <article key={key} className="recent-row">
                            <button type="button" className="recent-item" title={path}
                                    onClick={() => void onOpen(recent)} disabled={failed || busy}>
                                <ProjectCover name={name} image={previews.get(path)}/>
                                <span className="recent-info">
                                    <strong className="recent-name">
                                        {isPinned && <Pin size={13} aria-label="Pinned"/>}<span>{name}</span>
                                    </strong>
                                    {list ? <span className="recent-path">{path}</span> : (
                                        <span className="recent-meta">
                                            {getFrameworkTitle(framework)}<span>·</span><span>{fileLabel}</span>
                                        </span>
                                    )}
                                    {failed && <span className="recent-failed" role="status">Unavailable. Remove it from recents to dismiss this entry.</span>}
                                </span>
                            </button>
                            <div className="recent-options" onBlur={e => {
                                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMenu(null)
                            }} onKeyDown={e => {
                                if (e.key === 'Escape') {
                                    e.stopPropagation()
                                    setMenu(null)
                                    e.currentTarget.querySelector('button')?.focus()
                                }
                            }}>
                                <button type="button" className="recent-more" title={`Options for ${name}`}
                                        aria-expanded={menu === key} onClick={() => setMenu(menu === key ? null : key)}>
                                    <Ellipsis size={18}/>
                                </button>
                                <div className="recent-popover" hidden={menu !== key}>
                                    <button type="button" onClick={e => {
                                        e.currentTarget.parentElement?.parentElement?.querySelector('button')?.focus()
                                        update(list, isPinned ? pinned.filter(id => id !== key) : [...pinned, key])
                                        setMenu(null)
                                    }}>
                                        {isPinned ? <><PinOff size={15}/>Unpin project</> : <><Pin size={15}/>Pin project</>}
                                    </button>
                                    <button type="button" className="recent-item-remove" disabled={busy}
                                            title={`Remove ${name} from recent projects`} onClick={() => {
                                                setMenu(null)
                                                if (isPinned) update(list, pinned.filter(id => id !== key))
                                                void onRemove(recent)
                                            }}>
                                        <X size={16}/>Remove from recents
                                    </button>
                                </div>
                            </div>
                        </article>
                    )
                })}
            </div>
        </section>
    )
}
