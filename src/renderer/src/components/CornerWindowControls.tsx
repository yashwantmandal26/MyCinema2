import React, { useEffect, useRef, useState } from 'react'
import { Maximize2, Minimize2, Minus, X } from 'lucide-react'

export default function CornerWindowControls({ fullscreen, onToggleFullscreen, onClose, onVideo = false }: {
  fullscreen: boolean
  onToggleFullscreen: () => void
  onClose: () => void
  onVideo?: boolean
}) {
  const [visible, setVisible] = useState(false)
  const hideTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(hideTimer.current), [])

  const reveal = () => {
    window.clearTimeout(hideTimer.current)
    setVisible(true)
  }

  const hideSoon = () => {
    window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setVisible(false), 800)
  }

  const fullscreenLabel = fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'
  const closeLabel = onVideo ? 'Close player' : 'Close'
  const FullscreenIcon = fullscreen ? Minimize2 : Maximize2

  return (
    <div
      className={`window-controls-capsule fullscreen-window-controls fixed right-0 top-0 z-[260] ${onVideo ? 'on-video video-controls' : ''}`}
      data-visible={visible || undefined}
      data-fullscreen-gesture-ignore
      onMouseEnter={reveal}
      onMouseLeave={event => {
        if (!event.currentTarget.querySelector(':focus-visible')) hideSoon()
      }}
      onFocus={reveal}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) hideSoon()
      }}
      onClick={event => event.stopPropagation()}
    >
      <button type="button" title="Minimize" aria-label="Minimize" className="window-control-btn" onClick={() => window.api.minimizeWindow()}>
        <Minus size={15} strokeWidth={2.3} />
      </button>
      <button type="button" title={fullscreenLabel} aria-label={fullscreenLabel} className="window-control-btn" onClick={onToggleFullscreen}>
        <FullscreenIcon size={14} strokeWidth={2.2} />
      </button>
      <button type="button" title={closeLabel} aria-label={closeLabel} className="window-control-btn window-control-close" onClick={onClose}>
        <X size={18} strokeWidth={2.2} />
      </button>
    </div>
  )
}
