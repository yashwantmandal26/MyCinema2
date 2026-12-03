import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { ChevronRight, Cloud, GripVertical, WifiOff } from 'lucide-react'

const defaultOrder = [
  'trending-movies', 'library-movies', 'library-series', 'trending-series',
  'recent-movies', 'recent-series', 'upcoming-movies', 'upcoming-series',
  'india-movies', 'india-series', 'kdramas', 'anime',
  'netflix-movies', 'netflix-series', 'hotstar-movies', 'hotstar-series',
  'apple-movies', 'apple-series', 'prime-movies', 'prime-series'
] as const

type SectionId = typeof defaultOrder[number]
const storageKey = 'mycinema_home_section_order'

const readOrder = (): SectionId[] => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (Array.isArray(saved)) {
      const known = saved.filter((id): id is SectionId => defaultOrder.includes(id))
      return Array.from(new Set([...known, ...defaultOrder]))
    }
  } catch {
    // An unavailable or outdated preference falls back to the default order.
  }
  return [...defaultOrder]
}

type SectionControls = {
  source: 'offline' | 'online'
  expanded: boolean
  toggleExpanded: () => void
  dragHandle: (title: string) => React.ReactNode
}

const ControlsContext = createContext<SectionControls | null>(null)

export function HomeSourceIcon({ source }: { source: 'offline' | 'online' }) {
  const label = source === 'offline' ? 'Offline library' : 'Online catalog'
  const Icon = source === 'offline' ? WifiOff : Cloud
  return (
    <span className="home-source-icon" data-source={source} role="img" aria-label={label} title={label}>
      <Icon size={15} aria-hidden="true" />
    </span>
  )
}

export function HomeSectionHeader({ title, action, viewAll, canViewAll = true }: {
  title: string
  action?: React.ReactNode
  viewAll?: () => void
  canViewAll?: boolean
}) {
  const controls = useContext(ControlsContext)
  const onViewAll = viewAll || (canViewAll ? controls?.toggleExpanded : undefined)

  return (
    <div className="home-section-heading">
      <h2 className="home-source-title">
        {title}
        {controls && <HomeSourceIcon source={controls.source} />}
      </h2>
      <div className="home-section-actions">
        {action}
        {onViewAll && (
          <button
            type="button"
            className="home-view-all"
            onClick={onViewAll}
            aria-expanded={viewAll ? undefined : controls?.expanded}
          >
            {!viewAll && controls?.expanded ? 'Show less' : 'View all'} <ChevronRight size={16} />
          </button>
        )}
        {controls?.dragHandle(title)}
      </div>
    </div>
  )
}

export default function HomeSections({ sections }: { sections: Record<SectionId, React.ReactNode> }) {
  const [order, setOrder] = useState(readOrder)
  const [expanded, setExpanded] = useState<Partial<Record<SectionId, boolean>>>({})
  const [dropTarget, setDropTarget] = useState<SectionId | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const dragged = useRef<{ id: SectionId; title: string } | null>(null)
  const sectionList = useRef<HTMLDivElement>(null)
  const visibleOrder = order.filter(id => sections[id] != null)

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(order))
    } catch {
      // Reordering still works for the current session.
    }
  }, [order])

  useEffect(() => {
    const scroller = sectionList.current?.closest<HTMLElement>('.workspace-scroll')
    if (!scroller) return
    const edgeSize = 48
    let step = 0
    let frame = 0

    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
    }
    const scroll = () => {
      if (!dragged.current || !step) {
        stop()
        return
      }
      const previousTop = scroller.scrollTop
      scroller.scrollTop += step
      if (scroller.scrollTop === previousTop) stop()
      else frame = requestAnimationFrame(scroll)
    }
    const trackPointer = (event: DragEvent) => {
      if (!dragged.current) return
      const { top, bottom } = scroller.getBoundingClientRect()
      const upperEdge = Math.max(0, edgeSize - (event.clientY - top))
      const lowerEdge = Math.max(0, edgeSize - (bottom - event.clientY))
      step = Math.round((lowerEdge - upperEdge) / 4)
      if (step && !frame) frame = requestAnimationFrame(scroll)
    }
    const leaveScroller = (event: DragEvent) => {
      if (!scroller.contains(event.relatedTarget as Node | null)) stop()
    }
    scroller.addEventListener('dragover', trackPointer)
    scroller.addEventListener('dragleave', leaveScroller)
    return () => {
      stop()
      scroller.removeEventListener('dragover', trackPointer)
      scroller.removeEventListener('dragleave', leaveScroller)
    }
  }, [])

  const moveSection = (id: SectionId, target: SectionId, title: string) => {
    if (id === target) return
    setOrder(current => {
      const next = current.filter(item => item !== id)
      next.splice(current.indexOf(target), 0, id)
      return next
    })
    setAnnouncement(`${title} moved to section ${visibleOrder.indexOf(target) + 1} of ${visibleOrder.length}.`)
  }

  const clearDrag = () => {
    dragged.current = null
    setDropTarget(null)
  }

  return (
    <div ref={sectionList} className="home-sections">
      <span className="sr-only" aria-live="polite">{announcement}</span>
      {visibleOrder.map((id, index) => (
        <ControlsContext.Provider key={id} value={{
          source: id === 'library-movies' || id === 'library-series' ? 'offline' : 'online',
          expanded: Boolean(expanded[id]),
          toggleExpanded: () => setExpanded(current => ({ ...current, [id]: !current[id] })),
          dragHandle: title => (
            <button
              type="button"
              className="home-section-grip"
              aria-label={`Reorder ${title}`}
              aria-keyshortcuts="ArrowUp ArrowDown"
              title="Drag to reorder, or use the up and down arrow keys"
              draggable
              onDragStart={event => {
                dragged.current = { id, title }
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', title)
                const heading = event.currentTarget.closest('.home-section-heading')
                if (heading) {
                  const bounds = heading.getBoundingClientRect()
                  event.dataTransfer.setDragImage(heading, event.clientX - bounds.left, event.clientY - bounds.top)
                }
              }}
              onDragEnd={clearDrag}
              onKeyDown={event => {
                if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                event.preventDefault()
                const target = visibleOrder[index + (event.key === 'ArrowUp' ? -1 : 1)]
                if (!target) return
                const handle = event.currentTarget
                moveSection(id, target, title)
                requestAnimationFrame(() => {
                  handle.focus({ preventScroll: true })
                  handle.scrollIntoView({ block: 'nearest' })
                })
              }}
            >
              <GripVertical size={19} aria-hidden="true" />
            </button>
          )
        }}>
          <section
            className="workspace-home-section home-sortable-section mx-auto max-w-[1600px]"
            data-expanded={expanded[id] || undefined}
            data-drop-side={dropTarget === id && dragged.current
              ? (visibleOrder.indexOf(dragged.current.id) < index ? 'after' : 'before')
              : undefined}
            onDragOver={event => {
              if (!dragged.current) return
              if (dragged.current.id === id) {
                setDropTarget(null)
                return
              }
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              setDropTarget(id)
            }}
            onDragLeave={event => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setDropTarget(current => current === id ? null : current)
              }
            }}
            onDrop={event => {
              if (!dragged.current) return
              event.preventDefault()
              moveSection(dragged.current.id, id, dragged.current.title)
              clearDrag()
            }}
          >
            {sections[id]}
          </section>
        </ControlsContext.Provider>
      ))}
    </div>
  )
}
