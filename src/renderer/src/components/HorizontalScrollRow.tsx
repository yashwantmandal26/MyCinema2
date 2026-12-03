import React, { forwardRef, useRef, useState, useEffect, useCallback, useImperativeHandle } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface HorizontalScrollRowProps {
  children: React.ReactNode
  contentClassName?: string
  compact?: boolean
  className?: string
  innerClassName?: string
}

export type HorizontalScrollRowHandle = {
  scrollToStart: () => void
}

const HorizontalScrollRow = forwardRef<HorizontalScrollRowHandle, HorizontalScrollRowProps>(({ 
  children, 
  contentClassName = 'gap-4', 
  compact = false,
  className = '',
  innerClassName = ''
}, ref) => {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [showLeft, setShowLeft] = useState(false)
  const [showRight, setShowRight] = useState(false)
  const [isHovered, setIsHovered] = useState(false)

  const checkScroll = useCallback(() => {
    if (!scrollRef.current) return
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current
    setShowLeft(scrollLeft > 2)
    setShowRight(scrollLeft < scrollWidth - clientWidth - 2)
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    checkScroll()
    el.addEventListener('scroll', checkScroll, { passive: true })
    const observer = new ResizeObserver(checkScroll)
    observer.observe(el)
    return () => {
      el.removeEventListener('scroll', checkScroll)
      observer.disconnect()
    }
  }, [children, checkScroll])

  const scroll = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return
    const scrollAmount = scrollRef.current.clientWidth * 0.75
    scrollRef.current.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    })
  }

  const scrollToStart = useCallback(() => {
    if (!scrollRef.current) return
    scrollRef.current.scrollTo({
      left: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    })
  }, [])

  useImperativeHandle(ref, () => ({
    scrollToStart
  }), [scrollToStart])

  return (
    <div
      className={`workspace-scroll-row relative -mx-8 ${compact ? '' : '-mt-8'} ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Left scroll button */}
      <button
        type="button"
        onClick={() => scroll('left')}
        aria-label="Scroll left"
        aria-hidden={!showLeft}
        tabIndex={showLeft ? 0 : -1}
        style={{
          opacity: showLeft ? (isHovered ? 1 : 0.45) : 0,
          pointerEvents: showLeft ? 'auto' : 'none',
          transition: 'opacity 0.25s ease, transform 0.15s ease',
        }}
        className="scroll-nav-btn scroll-nav-btn--left"
      >
        <ChevronLeft size={28} strokeWidth={2.5} className="scroll-nav-btn__icon" />
      </button>

      {/* Scrollable row */}
      <div
        ref={scrollRef}
        className={`workspace-rail flex overflow-x-auto px-8 scrollbar-hide scroll-smooth ${
          innerClassName || (compact ? 'pt-1.5 pb-2.5' : 'pt-8 pb-8')
        } ${contentClassName}`}
      >
        {children}
      </div>

      {/* Right scroll button */}
      <button
        type="button"
        onClick={() => scroll('right')}
        aria-label="Scroll right"
        aria-hidden={!showRight}
        tabIndex={showRight ? 0 : -1}
        style={{
          opacity: showRight ? (isHovered ? 1 : 0.45) : 0,
          pointerEvents: showRight ? 'auto' : 'none',
          transition: 'opacity 0.25s ease, transform 0.15s ease',
        }}
        className="scroll-nav-btn scroll-nav-btn--right"
      >
        <ChevronRight size={28} strokeWidth={2.5} className="scroll-nav-btn__icon" />
      </button>
    </div>
  )
})

HorizontalScrollRow.displayName = 'HorizontalScrollRow'

export default HorizontalScrollRow
