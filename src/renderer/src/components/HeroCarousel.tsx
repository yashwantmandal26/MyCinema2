import React, { useState, useEffect, useRef } from 'react'
import { Play, ChevronLeft, ChevronRight, Loader2, Info, ExternalLink } from 'lucide-react'
import { Video } from '../types'
import { getOnlineResumeKey, safeUnfollowMovie, safeMarkFollowedMovieSeen } from '../utils/streamResume'
import { NewEpisodeBadge, OnlineBadge, NextEpisodeBadge, OttReleaseBadge } from './StreamBadges'

interface HeroCarouselProps {
  items: Video[]
  onPlay: (video: Video) => void
  onShowDetail: (video: Video) => void
  resumingKey?: string | null
  isActive?: boolean
}

const getHeroImageUrl = (path?: string | null) => {
  if (!path) return ''
  if (path.startsWith('https://image.tmdb.org/t/p/')) {
    return path.replace(/\/t\/p\/[^/]+\//, '/t/p/w1280/')
  }
  return path.startsWith('http') ? path : `media://file/${encodeURIComponent(path)}`
}

const getHeroLogoUrl = (path?: string | null) => {
  if (!path) return ''
  return path.startsWith('http') ? path : `media://file/${encodeURIComponent(path)}`
}

const HERO_AUTO_ADVANCE_MS = 5000

const getHeroItemKey = (video: Video) => `${video.type}:${video.tmdb_id || video.id}`
const hasOwnLogoResolution = (logoPaths: Record<string, string | null>, key: string) => (
  Object.prototype.hasOwnProperty.call(logoPaths, key)
)

const HeroCarousel: React.FC<HeroCarouselProps> = ({ items, onPlay, onShowDetail, resumingKey, isActive = true }) => {
  const [slide, setSlide] = useState({ current: 0, previous: -1 })
  const currentIndex = slide.current < items.length ? slide.current : 0
  const [isAutoPlaying, setIsAutoPlaying] = useState(true)
  const [isHovered, setIsHovered] = useState(false)
  const [hasFocus, setHasFocus] = useState(false)
  const [progressCycle, setProgressCycle] = useState(0)
  const [resolvedLogoPaths, setResolvedLogoPaths] = useState<Record<string, string | null>>({})
  const [failedLogoKeys, setFailedLogoKeys] = useState<Set<string>>(() => new Set())
  const [slowLogoKeys, setSlowLogoKeys] = useState<Set<string>>(() => new Set())
  const remainingMsRef = useRef<number>(HERO_AUTO_ADVANCE_MS)
  const startedAtRef = useRef<number | null>(null)

  const isAutoPaused = !isAutoPlaying || !isActive || items.length <= 1 || isHovered || hasFocus

  // Reset countdown cleanly when changing slide or leaving the Home view
  useEffect(() => {
    remainingMsRef.current = HERO_AUTO_ADVANCE_MS
    startedAtRef.current = null
    if (!isActive) {
      setProgressCycle((prev) => prev + 1)
    }
  }, [currentIndex, items.length, isActive])

  useEffect(() => {
    if (isAutoPaused) return
    const waitMs = Math.max(50, remainingMsRef.current)
    startedAtRef.current = Date.now()
    const timer = setTimeout(() => {
      remainingMsRef.current = HERO_AUTO_ADVANCE_MS
      startedAtRef.current = null
      setSlide({ current: (currentIndex + 1) % items.length, previous: currentIndex })
    }, waitMs)
    return () => {
      clearTimeout(timer)
      if (startedAtRef.current !== null) {
        const elapsed = Date.now() - startedAtRef.current
        remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed)
        startedAtRef.current = null
      }
    }
  }, [isAutoPaused, items.length, currentIndex])

  useEffect(() => {
    const candidateMap = new Map<string, Video>()
    items.forEach(item => {
      const key = getHeroItemKey(item)
      if (
        item.type !== 'video' &&
        Boolean(item.tmdb_id) &&
        !item.logo_path &&
        !hasOwnLogoResolution(resolvedLogoPaths, key)
      ) {
        candidateMap.set(key, item)
      }
    })
    const logoCandidates = Array.from(candidateMap.values())

    if (logoCandidates.length === 0) return
    let cancelled = false

    Promise.all(logoCandidates.map(async item => {
      const key = getHeroItemKey(item)
      const tmdbId = item.tmdb_id
      if (!tmdbId || item.type === 'video') return [key, null] as const

      try {
        const logoPath = await window.api.getTmdbTitleLogo(item.type, tmdbId)
        return [key, logoPath] as const
      } catch (error) {
        console.error(`[HeroCarousel] Failed to fetch title logo for ${key}:`, error)
        return [key, null] as const
      }
    })).then(entries => {
      if (cancelled) return
      setResolvedLogoPaths(previous => {
        const next = { ...previous }
        entries.forEach(([key, logoPath]) => {
          next[key] = logoPath
        })
        return next
      })
    })

    return () => {
      cancelled = true
    }
  }, [items, resolvedLogoPaths])

  const logoWaitItem = items[currentIndex]
  const logoWaitKey = logoWaitItem ? getHeroItemKey(logoWaitItem) : ''
  const shouldWaitForLogo = Boolean(
    logoWaitItem &&
    logoWaitItem.type !== 'video' &&
    logoWaitItem.tmdb_id &&
    !logoWaitItem.logo_path &&
    !failedLogoKeys.has(logoWaitKey) &&
    !hasOwnLogoResolution(resolvedLogoPaths, logoWaitKey)
  )

  useEffect(() => {
    if (!shouldWaitForLogo || !logoWaitKey) return

    const timer = window.setTimeout(() => {
      setSlowLogoKeys(previous => {
        const next = new Set(previous)
        next.add(logoWaitKey)
        return next
      })
    }, 1500)

    return () => window.clearTimeout(timer)
  }, [shouldWaitForLogo, logoWaitKey])

  if (items.length === 0) {
    return (
      <div className="hero-carousel-canvas keep-dark dark relative w-full min-h-[500px] h-[70vh] max-h-[720px] overflow-hidden skeleton">
        <div className="hero-overlay-left absolute inset-0">
          <div className="absolute bottom-0 left-0 right-0 p-8 md:p-14 max-w-4xl space-y-6">
            <div className="h-16 w-3/4 max-w-sm rounded-lg bg-white/10 skeleton" />
            <div className="flex gap-3">
              <div className="h-5 w-20 rounded bg-white/10 skeleton" />
              <div className="h-5 w-16 rounded bg-white/10 skeleton" />
              <div className="h-5 w-24 rounded bg-white/10 skeleton" />
            </div>
            <div className="space-y-3 pt-2">
              <div className="h-4 w-full max-w-2xl rounded bg-white/10 skeleton" />
              <div className="h-4 w-5/6 max-w-2xl rounded bg-white/10 skeleton" />
              <div className="h-4 w-4/6 max-w-2xl rounded bg-white/10 skeleton" />
            </div>
            <div className="flex items-center gap-4 pt-4">
              <div className="h-12 w-32 rounded-xl bg-white/10 skeleton" />
              <div className="h-12 w-32 rounded-xl bg-white/10 skeleton" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  const current = items[currentIndex]
  const currentKey = getHeroItemKey(current)
  const displayTitle = current.type === 'series' && current.series_name ? current.series_name : current.title
  const canResolveTmdbLogo = current.type !== 'video' && Boolean(current.tmdb_id)
  const logoLookupComplete = Boolean(current.logo_path) || !canResolveTmdbLogo || hasOwnLogoResolution(resolvedLogoPaths, currentKey)
  const resolvedLogoPath = current.logo_path || resolvedLogoPaths[currentKey] || null
  const visibleLogoPath = failedLogoKeys.has(currentKey) ? null : resolvedLogoPath
  const shouldShowTextFallback = logoLookupComplete || slowLogoKeys.has(currentKey)
  const progressPercent = current.last_watched_time && current.duration
    ? Math.min(100, Math.max(0, (current.last_watched_time / current.duration) * 100))
    : 0
  const episodeTag = current.season && current.episode
    ? `S${current.season} E${current.episode}`
    : null
  const isNext = Boolean(current.onlineNextEpisode || current.isNextEpisode)
  const actionLabel = current.onlineOttRelease
    ? (current.ottPlatform ? `Watch on ${current.ottPlatform}` : 'Stream on OTT')
    : current.onlineNewEpisode && episodeTag
      ? `Watch ${episodeTag}`
      : isNext && episodeTag
        ? `Play ${episodeTag}`
        : progressPercent > 0 ? 'Resume' : 'Play Now'
  const mediaLabel = current.type === 'series'
    ? episodeTag || 'Web Series'
    : current.type === 'video'
      ? 'Video'
      : 'Movie'

  const selectSlide = (index: number) => {
    if (currentIndex === index) return
    remainingMsRef.current = HERO_AUTO_ADVANCE_MS
    startedAtRef.current = null
    setProgressCycle((prev) => prev + 1)
    setSlide({ current: index, previous: currentIndex })
  }

  return (
    <div
      className="hero-carousel-canvas keep-dark dark relative w-full min-h-[500px] h-[70vh] max-h-[720px] overflow-hidden group cursor-pointer"
      onMouseEnter={() => {
        setIsHovered(true)
      }}
      onMouseMove={() => {
        if (!isHovered) setIsHovered(true)
      }}
      onMouseLeave={() => {
        setIsHovered(false)
      }}
      onFocusCapture={() => setHasFocus(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setHasFocus(false)
      }}
      onClick={() => onShowDetail(current)}
      data-fullscreen-gesture-ignore
    >
      {/* Background Backdrops */}
      {items.map((item, idx) => {
        const previousIndex = (currentIndex - 1 + items.length) % items.length
        const nextIndex = (currentIndex + 1) % items.length
        const shouldRenderVisuals = idx === currentIndex || idx === slide.previous || idx === previousIndex || idx === nextIndex
        const imageUrl = shouldRenderVisuals ? getHeroImageUrl(item.backdrop_path || item.poster_path) : ''

        return (
          <div
            key={getHeroItemKey(item)}
            className={`hero-backdrop-motion absolute inset-0 ${
              idx === currentIndex ? 'z-[1] opacity-100 scale-100' : 'opacity-0 scale-[1.025]'
            } ${
              idx === slide.previous ? 'hero-backdrop-outgoing' : ''
            }`}
          >
            {shouldRenderVisuals && (
              <>
                <img
                  src={imageUrl}
                  className="hero-backdrop-img relative z-10 h-full w-full object-cover object-[center_28%]"
                  alt=""
                  loading={idx === currentIndex ? 'eager' : 'lazy'}
                  decoding="async"
                  fetchPriority={idx === currentIndex ? 'high' : 'auto'}
                />
                {/* Focused Content Scrim (No unnecessary top, right, or radial vignettes) */}
                <div className="hero-overlay-left absolute inset-y-0 left-0 w-3/5 z-20 pointer-events-none" />
                <div className="hero-overlay-bottom absolute inset-x-0 bottom-0 h-44 z-20 pointer-events-none" />
              </>
            )}
          </div>
        )
      })}

      {/* Content */}
      <div key={currentKey} className="surface-enter hero-overlay workspace-hero-copy absolute inset-0 z-20 flex flex-col justify-end space-y-3 px-6 pb-20 pt-8 md:px-12">
        {visibleLogoPath ? (
          <img
            src={getHeroLogoUrl(visibleLogoPath)}
            alt={displayTitle}
            className="max-h-24 md:max-h-28 w-auto max-w-[min(620px,74vw)] object-contain object-left hero-split-logo"
            decoding="async"
            onError={() => {
              setFailedLogoKeys(previous => {
                const next = new Set(previous)
                next.add(currentKey)
                return next
              })
            }}
          />
        ) : shouldShowTextFallback ? (
          <h2 className="hero-title-text max-w-3xl text-3xl font-bold leading-tight tracking-tight text-white drop-shadow-lg md:text-5xl">
            {displayTitle}
          </h2>
        ) : (
          <div className="h-14 md:h-20" aria-hidden="true" />
        )}

        {/* Status badges */}
        {(current.isOnlineResume || current.isNextEpisode || current.onlineNextEpisode || current.onlineNewEpisode || current.onlineOttRelease) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {current.onlineOttRelease && <OttReleaseBadge platform={current.ottPlatform} />}
            {current.onlineNewEpisode && <NewEpisodeBadge />}
            {(current.isNextEpisode || current.onlineNextEpisode) && !current.onlineNewEpisode && <NextEpisodeBadge />}
            {current.isOnlineResume && <OnlineBadge />}
          </div>
        )}

        <div className="hero-meta-text flex flex-wrap items-center gap-2.5 text-xs font-semibold text-white/75">
          {current.release_year && (
            <>
              <span className="hero-meta-item text-white drop-shadow">{current.release_year}</span>
              <span className="hero-meta-dot w-1 h-1 bg-white/30 rounded-full" />
            </>
          )}
          <span className="hero-meta-badge uppercase tracking-widest text-white/80">{mediaLabel}</span>
          {current.vote_average ? (
            <>
              <span className="hero-meta-dot w-1 h-1 bg-white/30 rounded-full" />
              <span className="hero-meta-rating inline-flex items-center gap-1 text-amber-400 font-black">
                ★ {current.vote_average.toFixed(1)}
              </span>
            </>
          ) : null}
          {progressPercent > 0 && (
            <>
              <span className="hero-meta-dot w-1 h-1 bg-white/30 rounded-full" />
              <span className="hero-meta-progress uppercase tracking-widest text-primary font-black">{Math.round(progressPercent)}% watched</span>
            </>
          )}
        </div>

        {current.overview && <p className="hero-overview-text line-clamp-2 max-w-xl text-sm leading-relaxed text-white/75 drop-shadow-lg">{current.overview}</p>}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {current.onlineOttRelease ? (
            <>
              {/* Primary: Lands on DetailScreen */}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onShowDetail(current)
                }}
                className="flex items-center gap-2.5 bg-primary hover:brightness-110 text-[color:var(--c-on-accent)] px-7 py-3.5 rounded-2xl font-black text-xs tracking-widest transition-all shadow-lg shadow-primary/30 hover:scale-105 active:scale-95 uppercase italic"
              >
                <Info size={17} />
                <span>View Details</span>
              </button>

              {/* Secondary: Safe Direct Launch on Netflix/OTT Platform */}
              {current.ottPlatform && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    const cleanTitle = current.type === 'series' && current.series_name ? current.series_name : current.title
                    const pName = (current.ottPlatform || '').toLowerCase()
                    const url = pName.includes('netflix')
                      ? `https://www.netflix.com/search?q=${encodeURIComponent(cleanTitle)}`
                      : pName.includes('prime')
                        ? `https://www.primevideo.com/search/ref=atv_nb_sr?phrase=${encodeURIComponent(cleanTitle)}`
                        : pName.includes('hotstar')
                          ? `https://www.hotstar.com/in/explore?search_query=${encodeURIComponent(cleanTitle)}`
                          : `https://www.google.com/search?q=${encodeURIComponent(`${cleanTitle} watch on ${current.ottPlatform}`)}`

                    window.api.openExternalUrl?.(url)
                    if (current.tmdb_id) {
                      void safeUnfollowMovie(current.tmdb_id)
                      void safeMarkFollowedMovieSeen(current.tmdb_id)
                    }
                  }}
                  className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-5 py-3.5 rounded-2xl font-black text-xs tracking-widest transition-all border border-white/15 hover:border-white/30 hover:scale-105 active:scale-95 uppercase"
                  title={`Open ${current.ottPlatform} directly in browser`}
                >
                  <span>Watch on {current.ottPlatform}</span>
                  <ExternalLink size={13} className="opacity-70" />
                </button>
              )}
            </>
          ) : (
            <>
            <button
              disabled={Boolean(resumingKey) && getOnlineResumeKey(current) === resumingKey}
              onClick={(e) => {
                e.stopPropagation()
                onPlay(current)
              }}
              className="workspace-primary-action"
            >
              {Boolean(resumingKey) && getOnlineResumeKey(current) === resumingKey ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Loading…
                </>
              ) : (
                <>
                  <Play fill="currentColor" size={16} />
                  {actionLabel}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={(event) => { event.stopPropagation(); onShowDetail(current) }}
              className="workspace-hero-secondary"
            >
              <Info size={16} /> Details
            </button>
            </>
          )}
        </div>
      </div>

      {/* Navigation Controls */}
      <div className="hero-overlay absolute bottom-8 right-8 md:right-14 flex items-center gap-4 z-20">
        <button
          onClick={(e) => {
            e.stopPropagation()
            selectSlide((currentIndex - 1 + items.length) % items.length)
          }}
          aria-label="Previous featured title"
          className="hero-nav-btn p-3 rounded-full bg-gradient-to-br from-white/30 via-white/10 to-black/40 hover:from-white/40 hover:via-white/15 hover:to-black/50 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] transition-all border border-white/40 ring-1 ring-inset ring-white/15 shadow-[inset_0_1px_1px_rgba(255,255,255,0.38),0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-xl backdrop-saturate-150 hover:scale-110 active:scale-95"
        >
          <ChevronLeft size={24} />
        </button>
        <div className="flex gap-2 items-center">
          {items.map((_, idx) => {
            const isActiveDot = idx === currentIndex
            const hasProgressFill = isActiveDot && items.length > 1
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Go to slide ${idx + 1}`}
                onClick={(e) => {
                  e.stopPropagation()
                  selectSlide(idx)
                }}
                className={`relative h-1.5 overflow-hidden rounded-full transition-[width,background-color,transform] duration-300 ease-out cursor-pointer ${
                  isActiveDot
                    ? 'w-8 bg-white/35 ring-1 ring-inset ring-white/30 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)]'
                    : 'hero-nav-dot w-1.5 bg-white/75 hover:bg-white hover:scale-125 ring-1 ring-inset ring-white/35 shadow-[0_1px_5px_rgba(0,0,0,0.7)]'
                }`}
              >
                {hasProgressFill && (
                  <span
                    key={`hero-progress-${currentIndex}-${progressCycle}`}
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-primary transition-opacity duration-200"
                    style={{
                      animation: `heroDotProgress ${HERO_AUTO_ADVANCE_MS}ms linear forwards`,
                      animationPlayState: isAutoPaused ? 'paused' : 'running',
                      opacity: isAutoPaused ? 0.85 : 1,
                      willChange: 'transform'
                    }}
                  />
                )}
              </button>
            )
          })}
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation()
            selectSlide((currentIndex + 1) % items.length)
          }}
          aria-label="Next featured title"
          className="hero-nav-btn p-3 rounded-full bg-gradient-to-br from-white/30 via-white/10 to-black/40 hover:from-white/40 hover:via-white/15 hover:to-black/50 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] transition-all border border-white/40 ring-1 ring-inset ring-white/15 shadow-[inset_0_1px_1px_rgba(255,255,255,0.38),0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-xl backdrop-saturate-150 hover:scale-110 active:scale-95"
        >
          <ChevronRight size={24} />
        </button>
      </div>

      <style>{`
        @keyframes heroDotProgress {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
      `}</style>
    </div>
  )
}

export default React.memo(HeroCarousel)
