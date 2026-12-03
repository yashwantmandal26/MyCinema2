import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Video } from '../types'
import VideoCard, { VideoCardSkeleton } from '../components/VideoCard'
import HomeSections, { HomeSectionHeader, HomeSourceIcon } from '../components/HomeSections'
import HorizontalScrollRow, { type HorizontalScrollRowHandle } from '../components/HorizontalScrollRow'
import { groupSeriesCards } from '../utils/seriesCards'
import { groupMovieCards } from '../utils/mediaVersions'
import { streamRowToVideo, resumeOnlineStream, isOnlineProgressEnabled, isNewEpisodeNotifyEnabled, groupOnlineStreamRows, resolveOnlineNextEpisode, buildOnlineSeriesCard, formatSeasonEpisode, getOnlineResumeKey, safeGetStreamHistory, safeGetFollowedSeries, safeMarkFollowedSeen, safeCheckFollowedUpdates, shouldRunFollowCheck, stampFollowCheck, safeGetFollowedMovies, safeUnfollowMovie, safeMarkFollowedMovieSeen, safeCheckFollowedMovieUpdates, FOLLOW_TOAST_EVENT } from '../utils/streamResume'
import { Search as SearchIcon, Bookmark, Play, Info, ExternalLink, X, Loader2, Star, Film, Tv, HardDrive, Cloud, CheckCircle2, Bell, BellRing, RefreshCw, FolderPlus } from 'lucide-react'

interface HomeProps {
  onPlay: (video: Video) => void
  onShowDetail: (video: Video) => void
  onNavigate: (tab: 'movies' | 'series' | 'settings') => void
  refreshKey: number
  librarySearchRequest: number
  headerTools: HTMLDivElement | null
  isActive?: boolean
}

const TRENDING_RAIL_LIMIT = 10
const CONTINUE_WATCHING_LIMIT = 10
const VISIBLE_WATCH_QUEUE_ITEMS = 4
const POSTER_RAIL_CARD_CLASS = 'workspace-rail-card'
const DISCOVERY_GROUPS = ['trending', 'releases', 'regional', 'providers'] as const
type DiscoveryGroup = typeof DISCOVERY_GROUPS[number]

const HOME_SNAPSHOT_STORAGE_KEY = 'mycinema_home_snapshot_v5'

type HomeSnapshot = {
  continueWatching: Video[]
  recentMovies: Video[]
  recentSeries: Video[]
  trendingMovies: Video[]
  trendingSeries: Video[]
  recentlyReleasedMovies?: Video[]
  recentlyReleasedSeries?: Video[]
  upcomingMovies?: Video[]
  upcomingSeries?: Video[]
  trendingIndiaMovies: Video[]
  trendingIndiaSeries: Video[]
  trendingKdrama: Video[]
  trendingAnime: Video[]
  trendingNetflixMovies: Video[]
  trendingNetflixSeries: Video[]
  trendingJioHotstarMovies: Video[]
  trendingJioHotstarSeries: Video[]
  trendingAppleMovies: Video[]
  trendingAppleSeries: Video[]
  trendingPrimeMovies: Video[]
  trendingPrimeSeries: Video[]
  trendingIndia?: Video[]
  timestamp: number
}

type SearchAvailability = 'local' | 'watchlist' | 'online'

type SearchResultVideo = Video & {
  searchAvailability?: SearchAvailability
  searchLabel?: string
}

const readHomeSnapshot = (): HomeSnapshot | null => {
  try {
    const raw = localStorage.getItem(HOME_SNAPSHOT_STORAGE_KEY)
    if (!raw) return null

    const parsed = JSON.parse(raw) as Partial<HomeSnapshot>
    if (!parsed || typeof parsed !== 'object') return null

    const legacyTrendingIndia = Array.isArray(parsed.trendingIndia) ? parsed.trendingIndia : []

    return {
      continueWatching: Array.isArray(parsed.continueWatching) ? parsed.continueWatching : [],
      recentMovies: Array.isArray(parsed.recentMovies) ? parsed.recentMovies : [],
      recentSeries: Array.isArray(parsed.recentSeries) ? parsed.recentSeries : [],
      trendingMovies: Array.isArray(parsed.trendingMovies) ? parsed.trendingMovies : [],
      trendingSeries: Array.isArray(parsed.trendingSeries) ? parsed.trendingSeries : [],
      recentlyReleasedMovies: Array.isArray(parsed.recentlyReleasedMovies) ? parsed.recentlyReleasedMovies : [],
      recentlyReleasedSeries: Array.isArray(parsed.recentlyReleasedSeries) ? parsed.recentlyReleasedSeries : [],
      upcomingMovies: Array.isArray(parsed.upcomingMovies) ? parsed.upcomingMovies : [],
      upcomingSeries: Array.isArray(parsed.upcomingSeries) ? parsed.upcomingSeries : [],
      trendingIndiaMovies: Array.isArray(parsed.trendingIndiaMovies)
        ? parsed.trendingIndiaMovies
        : legacyTrendingIndia.filter(video => video.type !== 'series'),
      trendingIndiaSeries: Array.isArray(parsed.trendingIndiaSeries)
        ? parsed.trendingIndiaSeries
        : legacyTrendingIndia.filter(video => video.type === 'series'),
      trendingKdrama: Array.isArray(parsed.trendingKdrama) ? parsed.trendingKdrama : [],
      trendingAnime: Array.isArray(parsed.trendingAnime) ? parsed.trendingAnime : [],
      trendingNetflixMovies: Array.isArray(parsed.trendingNetflixMovies) ? parsed.trendingNetflixMovies : [],
      trendingNetflixSeries: Array.isArray(parsed.trendingNetflixSeries) ? parsed.trendingNetflixSeries : [],
      trendingJioHotstarMovies: Array.isArray(parsed.trendingJioHotstarMovies) ? parsed.trendingJioHotstarMovies : [],
      trendingJioHotstarSeries: Array.isArray(parsed.trendingJioHotstarSeries) ? parsed.trendingJioHotstarSeries : [],
      trendingAppleMovies: Array.isArray(parsed.trendingAppleMovies) ? parsed.trendingAppleMovies : [],
      trendingAppleSeries: Array.isArray(parsed.trendingAppleSeries) ? parsed.trendingAppleSeries : [],
      trendingPrimeMovies: Array.isArray(parsed.trendingPrimeMovies) ? parsed.trendingPrimeMovies : [],
      trendingPrimeSeries: Array.isArray(parsed.trendingPrimeSeries) ? parsed.trendingPrimeSeries : [],
      timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : 0
    }
  } catch {
    return null
  }
}

const writeHomeSnapshot = (snapshot: Omit<HomeSnapshot, 'timestamp'>) => {
  const hasAnyContent = [
    snapshot.continueWatching,
    snapshot.recentMovies,
    snapshot.recentSeries,
    snapshot.trendingMovies,
    snapshot.trendingSeries,
    snapshot.recentlyReleasedMovies || [],
    snapshot.recentlyReleasedSeries || [],
    snapshot.upcomingMovies || [],
    snapshot.upcomingSeries || [],
    snapshot.trendingIndiaMovies,
    snapshot.trendingIndiaSeries,
    snapshot.trendingKdrama,
    snapshot.trendingAnime,
    snapshot.trendingNetflixMovies,
    snapshot.trendingNetflixSeries,
    snapshot.trendingJioHotstarMovies,
    snapshot.trendingJioHotstarSeries,
    snapshot.trendingAppleMovies,
    snapshot.trendingAppleSeries,
    snapshot.trendingPrimeMovies,
    snapshot.trendingPrimeSeries
  ].some(items => items.length > 0)

  if (!hasAnyContent) return

  try {
    localStorage.setItem(HOME_SNAPSHOT_STORAGE_KEY, JSON.stringify({
      ...snapshot,
      timestamp: Date.now()
    }))
  } catch (err) {
    console.warn('[Home] Failed to persist startup snapshot:', err)
  }
}

const getImageUrl = (path?: string | null) => {
  if (!path) return null
  return path.startsWith('http') ? path : `media://file/${encodeURIComponent(path)}`
}

const getTmdbImageUrl = (path?: string | null, size: 'w342' | 'w500' | 'w780' | 'w1280' = 'w500') => {
  if (!path) return null
  return path.startsWith('http') ? path : `https://image.tmdb.org/t/p/${size}${path}`
}

const mapTmdbSearchResult = (item: any): Video => {
  const isSeries = item.media_type === 'tv'
  const title = isSeries ? item.name : item.title
  const releaseDate = isSeries ? item.first_air_date : item.release_date
  const releaseYear = releaseDate ? Number(String(releaseDate).slice(0, 4)) : undefined

  return {
    id: -Number(item.id || Date.now()),
    title: title || 'Untitled',
    file_path: '',
    type: isSeries ? 'series' : 'movie',
    series_name: isSeries ? title : undefined,
    poster_path: getTmdbImageUrl(item.poster_path, 'w780') || undefined,
    backdrop_path: getTmdbImageUrl(item.backdrop_path, 'w1280') || undefined,
    overview: item.overview || undefined,
    vote_average: typeof item.vote_average === 'number' ? item.vote_average : undefined,
    release_year: releaseYear,
    release_date: releaseDate || undefined,
    tmdb_id: item.id,
    isExternal: true
  }
}

const normalizeSearchText = (value?: string | null) => (
  (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
)

const getSearchTitle = (video: Video) => (
  video.type === 'series' && video.series_name ? video.series_name : video.title
)

const videoMatchesQuery = (video: Video, query: string) => {
  const normalizedQuery = normalizeSearchText(query)
  if (!normalizedQuery) return false
  const searchable = normalizeSearchText([
    video.title,
    video.series_name,
    video.release_year?.toString()
  ].filter(Boolean).join(' '))
  return searchable.includes(normalizedQuery)
}

const getSearchResultKey = (video: Video) => {
  if (video.tmdb_id) return `${video.type}:${video.tmdb_id}`
  return `local:${video.id}`
}

const sameTmdbTitle = (a: Video, b: Video) => (
  Boolean(a.tmdb_id && b.tmdb_id && a.tmdb_id === b.tmdb_id && a.type === b.type)
)

const formatDuration = (seconds?: number) => {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return null
  if (seconds < 60) return `${Math.max(1, Math.floor(seconds))}s`
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

const getProgressPercent = (video: Video) => {
  if (!video.last_watched_time || !video.duration) return 0
  return Math.min(100, Math.max(0, (video.last_watched_time / video.duration) * 100))
}

const getWatchStatus = (video: Video) => {
  if (video.onlineOttRelease) return video.ottPlatform ? 'Now on ' + video.ottPlatform : 'Now streaming'
  if (video.onlineNewEpisode) return 'New episode'
  if (video.onlineNextEpisode || video.isNextEpisode) return 'Up next'
  const position = formatDuration(video.last_watched_time)
  const duration = formatDuration(video.duration)
  if (position && duration) return position + ' / ' + duration + ' (' + Math.round(getProgressPercent(video)) + '%)'
  if (position) return position + ' watched'
  return null
}

const isContinueWatchingTitle = (video: Video) => {
  if (video.type === 'series') return true
  return video.type === 'movie'
}

const parseTimestamp = (val?: string | number | null): number => {
  if (!val) return 0
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0
  let str = String(val).trim()
  if (!str) return 0
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)) {
    str = str.replace(' ', 'T') + 'Z'
  }
  const t = new Date(str).getTime()
  return Number.isFinite(t) ? t : 0
}

const getEpisodeLabel = (video: Video) => {
  if (video.type !== 'series') return null
  if (video.season && video.episode) return `S${video.season} E${video.episode}`
  if (video.episode) return `Episode ${video.episode}`
  return video.title && video.series_name && video.title !== video.series_name ? video.title : null
}

const groupContinueWatching = (videos: Video[]) => {
  const grouped: Video[] = []
  const seenSeries = new Set<string>()

  for (const video of videos.filter(isContinueWatchingTitle)) {
    if (video.type !== 'series' || !video.series_name) {
      grouped.push(video)
      continue
    }

    const key = video.tmdb_id ? `tmdb:${video.tmdb_id}` : video.series_name.trim().toLowerCase()
    if (seenSeries.has(key)) continue

    const isNext = (Number(video.last_watched_time) || 0) === 0
    grouped.push({
      ...video,
      isNextEpisode: isNext,
      tagline: isNext && !video.tagline
        ? (video.title && video.title !== video.series_name ? `Up next · ${video.title}` : (getEpisodeLabel(video) ? `Up next · ${getEpisodeLabel(video)}` : video.tagline))
        : video.tagline
    })
    seenSeries.add(key)
  }

  return grouped
}

const getFeatureKey = (video: Video) =>
  video.isOnlineResume ? getOnlineResumeKey(video) : video.type + ':' + (video.tmdb_id || video.id)

const WatchArtwork: React.FC<{ video: Video; featured?: boolean }> = ({ video, featured }) => {
  const sources = [video.backdrop_path, video.still_path, video.poster_path]
    .map(getImageUrl)
    .filter((source, index, urls): source is string => Boolean(source) && urls.indexOf(source) === index)
  const [imageIndex, setImageIndex] = useState(0)

  return (
    <div className="home-watch-art" aria-hidden="true">
      {sources[imageIndex] ? (
        <img
          src={sources[imageIndex]}
          alt=""
          decoding="async"
          loading={featured ? 'eager' : 'lazy'}
          onError={() => setImageIndex(index => index + 1)}
        />
      ) : <Film size={featured ? 36 : 21} strokeWidth={1.25} />}
    </div>
  )
}

const WatchProgress: React.FC<{ video: Video }> = ({ video }) => (
  <progress
    className="home-watch-progress"
    value={getProgressPercent(video)}
    max={100}
    aria-label={getSearchTitle(video) + ' watch progress'}
  />
)

const WatchFeature: React.FC<{
  items: Video[]
  onPlay: (video: Video) => void
  onShowDetail: (video: Video) => void
  onOpenProvider: (video: Video) => void
  resumingKey: string | null
}> = ({ items, onPlay, onShowDetail, onOpenProvider, resumingKey }) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const featuredActionRef = useRef<HTMLButtonElement>(null)
  const current = items.find(item => getFeatureKey(item) === selectedKey) || items[0]
  if (!current) return null

  const title = getSearchTitle(current)
  const episode = getEpisodeLabel(current)
  const genre = current.genres?.split(',')[0]?.trim()
  const duration = formatDuration(current.duration)
  const status = getWatchStatus(current)
  const isResuming = Boolean(resumingKey && getOnlineResumeKey(current) === resumingKey)
  const isNextEpisode = current.onlineNextEpisode || current.isNextEpisode || current.onlineNewEpisode
  const playLabel = isNextEpisode && episode
    ? 'Play ' + episode
    : current.last_watched_time ? 'Resume' : 'Play'
  const queue = items.filter(item => item !== current)

  return (
    <div className="home-watch-layout" data-has-queue={queue.length > 0 || undefined}>
      <article className="home-watch-feature">
        <WatchArtwork key={JSON.stringify([current.backdrop_path, current.still_path, current.poster_path])} video={current} featured />
        <div className="home-watch-description">
          <div className="home-watch-copy">
            <h2 title={title}>{title}</h2>
            <p className="home-watch-meta">
              {[episode || (current.type === 'series' ? 'Web Series' : 'Movie'), genre, current.release_year, duration].filter(Boolean).join(' · ')}
            </p>
            {status && (
              <div className="home-watch-status">
                {getProgressPercent(current) > 0 && <WatchProgress video={current} />}
                <span>{status}</span>
              </div>
            )}
          </div>
          <div className="home-watch-actions">
            {current.onlineOttRelease ? (
              current.ottPlatform && (
                <button type="button" className="home-watch-resume" onClick={() => onOpenProvider(current)}>
                  <ExternalLink size={16} /> Watch on {current.ottPlatform}
                </button>
              )
            ) : (
              <button type="button" className="home-watch-resume" disabled={isResuming} onClick={() => onPlay(current)}>
                {isResuming ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} fill="currentColor" />}
                {isResuming ? 'Loading…' : playLabel}
              </button>
            )}
            <button ref={featuredActionRef} type="button" className="home-watch-details" onClick={() => onShowDetail(current)}>
              <Info size={16} /> Details
            </button>
          </div>
        </div>
      </article>
      {queue.length > 0 && (
        <ul
          className="home-watch-queue"
          data-overflow={queue.length > VISIBLE_WATCH_QUEUE_ITEMS || undefined}
          aria-label="More titles in this section"
        >
          {queue.map(item => {
            const key = getFeatureKey(item)
            const itemTitle = getSearchTitle(item)
            const itemStatus = getWatchStatus(item) || getEpisodeLabel(item) || formatDuration(item.duration)
            return (
              <li key={key}>
                <button
                  type="button"
                  className="home-watch-queue-item"
                  onClick={event => {
                    setSelectedKey(key)
                    if (event.detail === 0) featuredActionRef.current?.focus()
                  }}
                >
                  <WatchArtwork key={JSON.stringify([item.backdrop_path, item.still_path, item.poster_path])} video={item} />
                  <span className="home-watch-queue-copy">
                    <span className="home-watch-queue-title" title={itemTitle}>{itemTitle}</span>
                    {itemStatus && <span className="home-watch-meta">{itemStatus}</span>}
                    {getProgressPercent(item) > 0 && <WatchProgress video={item} />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const SearchResultCard: React.FC<{
  video: SearchResultVideo
  onSelect: (video: SearchResultVideo) => void
  onWarm: (video: SearchResultVideo) => void
  onAddToWatchlist: (video: SearchResultVideo) => void
}> = ({ video, onSelect, onWarm, onAddToWatchlist }) => {
  const poster = getImageUrl(video.poster_path)
  const title = getSearchTitle(video)
  const availability = video.searchAvailability || (video.isExternal ? 'online' : 'local')
  const availabilityClasses = {
    local: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    watchlist: 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    online: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
  }[availability]
  const AvailabilityIcon = availability === 'local' ? HardDrive : availability === 'watchlist' ? CheckCircle2 : Cloud
  const canAddToWatchlist = availability !== 'local' && !video.is_watchlist

  return (
    <div
      className="group/result relative flex w-full items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-left transition-colors hover:border-primary/35 hover:bg-white dark:border-white/5 dark:bg-white/[0.035] dark:hover:bg-white/[0.07]"
      onMouseEnter={() => onWarm(video)}
    >
      <button type="button" className="absolute inset-0 z-10 rounded-xl" aria-label={`View details for ${title}`} onFocus={() => onWarm(video)} onClick={() => onSelect(video)} />
      <div className="h-[92px] w-[62px] shrink-0 overflow-hidden rounded-xl bg-slate-100 ring-1 ring-black/5 dark:bg-white/5 dark:ring-white/8">
        {poster ? (
          <img src={poster} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover/result:scale-105" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-400 dark:text-white/20">
            {video.type === 'series' ? <Tv size={20} /> : <Film size={20} />}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${availabilityClasses}`}>
            <AvailabilityIcon size={10} />
            {video.searchLabel || (availability === 'local' ? 'In Library' : availability === 'watchlist' ? 'Watchlist' : 'Online')}
          </span>
          <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest text-slate-600 dark:border-white/10 dark:bg-black/25 dark:text-white/45">
            {video.type === 'series' ? 'Series' : 'Movie'}
          </span>
          {video.release_year && (
            <span className="text-[10px] font-black text-slate-400 dark:text-white/30">{video.release_year}</span>
          )}
          {video.vote_average ? (
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-black text-amber-500 dark:text-yellow-400">
              <Star size={10} fill="currentColor" />
              {video.vote_average.toFixed(1)}
            </span>
          ) : null}
        </div>
        <h4 className="truncate text-sm font-black text-slate-900 dark:text-white transition-colors group-hover/result:text-primary">{title}</h4>
        <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-5 text-slate-500 dark:text-white/45">
          {video.overview || 'Open details to explore this title.'}
        </p>
      </div>
      {canAddToWatchlist ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            onAddToWatchlist(video)
          }}
          className="relative z-20 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition-colors hover:bg-amber-500/15 hover:text-amber-600 dark:bg-white/5 dark:text-white/45 dark:hover:text-amber-400"
          aria-label={`Add ${title} to watchlist`}
          title="Add to Watchlist"
        >
          <Bookmark size={16} />
        </button>
      ) : (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-white/5 dark:text-white/35">
          {availability === 'local' ? <Play size={16} fill="currentColor" /> : <Bookmark size={16} fill="currentColor" />}
        </div>
      )}
    </div>
  )
}

const isIndianContent = (video: Video): boolean => {
  if (!video) return false
  if (video.is_indian) return true
  const originCountries = video.origin_country
  if (Array.isArray(originCountries) && originCountries.includes('IN')) return true
  if (typeof originCountries === 'string' && (originCountries as string).toUpperCase() === 'IN') return true
  const lang = (video.original_language || '').toLowerCase().trim()
  return ['hi', 'te', 'ta', 'ml', 'kn', 'pa', 'bn', 'mr', 'gu', 'or', 'as', 'ur'].includes(lang)
}

const parseDateMs = (dateStr?: string | null): number => {
  if (!dateStr) return 0
  const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) {
    const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    return isNaN(d.getTime()) ? 0 : d.getTime()
  }
  const t = new Date(dateStr).getTime()
  return isNaN(t) ? 0 : t
}

const sortRecentAntichronological = (a: Video, b: Video) => {
  const timeA = parseDateMs(a.release_date) || -Infinity
  const timeB = parseDateMs(b.release_date) || -Infinity
  if (timeB !== timeA) return timeB - timeA
  return (b.vote_average || 0) - (a.vote_average || 0)
}

const sortUpcomingChronological = (a: Video, b: Video) => {
  const timeA = parseDateMs(a.release_date) || Infinity
  const timeB = parseDateMs(b.release_date) || Infinity
  if (timeA !== timeB) return timeA - timeB
  const popDiff = (b.popularity || 0) - (a.popularity || 0)
  if (popDiff !== 0) return popDiff
  const voteDiff = (b.vote_average || 0) - (a.vote_average || 0)
  if (voteDiff !== 0) return voteDiff
  return Number(a.id || a.tmdb_id || 0) - Number(b.id || b.tmdb_id || 0)
}


const Home: React.FC<HomeProps> = ({ onPlay, onShowDetail, onNavigate, refreshKey, librarySearchRequest, headerTools, isActive = true }) => {
  const [initialSnapshot] = useState(readHomeSnapshot)
  const [continueWatching, setContinueWatching] = useState<Video[]>(() => initialSnapshot?.continueWatching || [])
  const [recentMovies, setRecentMovies] = useState<Video[]>(() => initialSnapshot?.recentMovies || [])
  const [recentSeries, setRecentSeries] = useState<Video[]>(() => initialSnapshot?.recentSeries || [])
  const [pendingDiscovery, setPendingDiscovery] = useState<readonly DiscoveryGroup[]>(DISCOVERY_GROUPS)
  const discoveryRequestRef = useRef(0)
  const [trendingMovies, setTrendingMovies] = useState<Video[]>(() => initialSnapshot?.trendingMovies || [])
  const [trendingSeries, setTrendingSeries] = useState<Video[]>(() => initialSnapshot?.trendingSeries || [])
  const [trendingIndiaMovies, setTrendingIndiaMovies] = useState<Video[]>(() => initialSnapshot?.trendingIndiaMovies || [])
  const [trendingIndiaSeries, setTrendingIndiaSeries] = useState<Video[]>(() => initialSnapshot?.trendingIndiaSeries || [])
  const [trendingKdrama, setTrendingKdrama] = useState<Video[]>(() => initialSnapshot?.trendingKdrama || [])
  const [trendingAnime, setTrendingAnime] = useState<Video[]>(() => initialSnapshot?.trendingAnime || [])
  const [trendingNetflixMovies, setTrendingNetflixMovies] = useState<Video[]>(() => initialSnapshot?.trendingNetflixMovies || [])
  const [trendingNetflixSeries, setTrendingNetflixSeries] = useState<Video[]>(() => initialSnapshot?.trendingNetflixSeries || [])
  const [trendingJioHotstarMovies, setTrendingJioHotstarMovies] = useState<Video[]>(() => initialSnapshot?.trendingJioHotstarMovies || [])
  const [trendingJioHotstarSeries, setTrendingJioHotstarSeries] = useState<Video[]>(() => initialSnapshot?.trendingJioHotstarSeries || [])
  const [trendingAppleMovies, setTrendingAppleMovies] = useState<Video[]>(() => initialSnapshot?.trendingAppleMovies || [])
  const [trendingAppleSeries, setTrendingAppleSeries] = useState<Video[]>(() => initialSnapshot?.trendingAppleSeries || [])
  const [trendingPrimeMovies, setTrendingPrimeMovies] = useState<Video[]>(() => initialSnapshot?.trendingPrimeMovies || [])
  const [trendingPrimeSeries, setTrendingPrimeSeries] = useState<Video[]>(() => initialSnapshot?.trendingPrimeSeries || [])
  const [recentlyReleasedMovies, setRecentlyReleasedMovies] = useState<Video[]>(() => initialSnapshot?.recentlyReleasedMovies || [])
  const [recentlyReleasedSeries, setRecentlyReleasedSeries] = useState<Video[]>(() => initialSnapshot?.recentlyReleasedSeries || [])
  const [recentMovieFilter, setRecentMovieFilter] = useState<'all' | 'indian' | 'international'>('all')
  const [recentSeriesFilter, setRecentSeriesFilter] = useState<'all' | 'indian' | 'international'>('all')
  const [upcomingMovies, setUpcomingMovies] = useState<Video[]>(() => initialSnapshot?.upcomingMovies || [])
  const [upcomingSeries, setUpcomingSeries] = useState<Video[]>(() => initialSnapshot?.upcomingSeries || [])
  const [upcomingMovieFilter, setUpcomingMovieFilter] = useState<'all' | 'indian' | 'international'>('all')
  const [upcomingSeriesFilter, setUpcomingSeriesFilter] = useState<'all' | 'indian' | 'international'>('all')
  const [isRefreshingDiscovery, setIsRefreshingDiscovery] = useState(false)

  const displayedTrendingMovies = useMemo(() => {
    const todayStr = new Date().toISOString().substring(0, 10)
    return trendingMovies.filter(v => {
      const releaseDate = v.release_date ? String(v.release_date).trim().substring(0, 10) : ''
      return Boolean(releaseDate && releaseDate <= todayStr)
    })
  }, [trendingMovies])

  const displayedTrendingSeries = useMemo(() => {
    const todayStr = new Date().toISOString().substring(0, 10)
    return trendingSeries.filter(v => {
      const releaseDate = v.release_date ? String(v.release_date).trim().substring(0, 10) : ''
      return Boolean(releaseDate && releaseDate <= todayStr)
    })
  }, [trendingSeries])

  const displayedRecentMovies = useMemo(() => {
    const todayStr = new Date().toISOString().substring(0, 10)
    let list = recentlyReleasedMovies.filter(v => {
      const releaseDate = v.release_date ? String(v.release_date).trim().substring(0, 10) : ''
      return Boolean(releaseDate && releaseDate <= todayStr)
    })
    if (recentMovieFilter === 'indian') {
      list = list.filter(isIndianContent)
    } else if (recentMovieFilter === 'international') {
      list = list.filter(v => !isIndianContent(v))
    }
    return [...list].sort(sortRecentAntichronological)
  }, [recentlyReleasedMovies, recentMovieFilter])

  const displayedRecentSeries = useMemo(() => {
    const todayStr = new Date().toISOString().substring(0, 10)
    let list = recentlyReleasedSeries.filter(v => {
      const releaseDate = v.release_date ? String(v.release_date).trim().substring(0, 10) : ''
      return Boolean(releaseDate && releaseDate <= todayStr)
    })
    if (recentSeriesFilter === 'indian') {
      list = list.filter(isIndianContent)
    } else if (recentSeriesFilter === 'international') {
      list = list.filter(v => !isIndianContent(v))
    }
    return [...list].sort(sortRecentAntichronological)
  }, [recentlyReleasedSeries, recentSeriesFilter])

  const displayedUpcomingMovies = useMemo(() => {
    const today = new Date()
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const tomorrowStr = tomorrow.toISOString().substring(0, 10)

    let list = upcomingMovies.filter(v => {
      const releaseDate = v.release_date ? String(v.release_date).trim().substring(0, 10) : ''
      return Boolean(releaseDate && releaseDate >= tomorrowStr)
    })
    if (upcomingMovieFilter === 'indian') {
      list = list.filter(isIndianContent)
    } else if (upcomingMovieFilter === 'international') {
      list = list.filter(v => !isIndianContent(v))
    }
    return [...list].sort(sortUpcomingChronological)
  }, [upcomingMovies, upcomingMovieFilter])

  const displayedUpcomingSeries = useMemo(() => {
    const today = new Date()
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const tomorrowStr = tomorrow.toISOString().substring(0, 10)

    let list = upcomingSeries.filter(v => {
      const releaseDate = v.release_date ? String(v.release_date).trim().substring(0, 10) : ''
      return Boolean(releaseDate && releaseDate >= tomorrowStr)
    })

    // Strictly filter out any non-Hindi Indian regional series from upcoming series
    list = list.filter(v => {
      if (isIndianContent(v)) {
        const lang = (v.original_language || '').toLowerCase().trim()
        return lang === 'hi' || (Boolean(v.is_indian) && (lang === 'hi' || !lang))
      }
      return true
    })

    if (upcomingSeriesFilter === 'indian') {
      list = list.filter(v => {
        const lang = (v.original_language || '').toLowerCase().trim()
        return isIndianContent(v) && (lang === 'hi' || (Boolean(v.is_indian) && (lang === 'hi' || !lang)))
      })
    } else if (upcomingSeriesFilter === 'international') {
      list = list.filter(v => !isIndianContent(v))
    }
    return [...list].sort(sortUpcomingChronological)
  }, [upcomingSeries, upcomingSeriesFilter])
  const [allLibraryVideos, setAllLibraryVideos] = useState<Video[]>([])
  const [localDataLoaded, setLocalDataLoaded] = useState(() => Boolean(initialSnapshot))
  const [homeFolderScanPath, setHomeFolderScanPath] = useState<string | null>(null)
  const globalMoviesRef = useRef<HorizontalScrollRowHandle>(null)
  const globalSeriesRef = useRef<HorizontalScrollRowHandle>(null)
  const recentlyReleasedMoviesRef = useRef<HorizontalScrollRowHandle>(null)
  const recentlyReleasedSeriesRef = useRef<HorizontalScrollRowHandle>(null)
  const upcomingMoviesRef = useRef<HorizontalScrollRowHandle>(null)
  const upcomingSeriesRef = useRef<HorizontalScrollRowHandle>(null)
  const indiaMoviesRef = useRef<HorizontalScrollRowHandle>(null)
  const indiaSeriesRef = useRef<HorizontalScrollRowHandle>(null)
  const kdramaRef = useRef<HorizontalScrollRowHandle>(null)
  const animeRef = useRef<HorizontalScrollRowHandle>(null)
  const netflixMoviesRef = useRef<HorizontalScrollRowHandle>(null)
  const netflixSeriesRef = useRef<HorizontalScrollRowHandle>(null)
  const jioHotstarMoviesRef = useRef<HorizontalScrollRowHandle>(null)
  const jioHotstarSeriesRef = useRef<HorizontalScrollRowHandle>(null)
  const appleMoviesRef = useRef<HorizontalScrollRowHandle>(null)
  const appleSeriesRef = useRef<HorizontalScrollRowHandle>(null)
  const primeMoviesRef = useRef<HorizontalScrollRowHandle>(null)
  const primeSeriesRef = useRef<HorizontalScrollRowHandle>(null)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResultVideo[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [watchlistItems, setWatchlistItems] = useState<Video[]>([])
  const [savingWatchlist, setSavingWatchlist] = useState(false)
  const [followedSeries, setFollowedSeries] = useState<any[]>([])
  const [followToast, setFollowToast] = useState<string | null>(null)
  const handledSearchRequest = useRef(0)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchBoxRef = useRef<HTMLDivElement>(null)
  const searchCacheRef = useRef<Map<string, SearchResultVideo[]>>(new Map())
  const didRunInitialRefreshRef = useRef(false)
  const discoveryTimersRef = useRef<number[]>([])
  const lastDiscoveryFetchTimeRef = useRef<number>(initialSnapshot?.timestamp || 0)


  const refreshLocalHomeData = useCallback(async () => {
    try {
      const [allVideos, cw, streamHistory, followed, followedMovies] = await Promise.all([
        window.api.getVideos(),
        window.api.getContinueWatching(),
        (async () => {
          if (!isOnlineProgressEnabled()) return []
          return await safeGetStreamHistory(100)
        })(),
        (async () => {
          if (!isOnlineProgressEnabled() || !isNewEpisodeNotifyEnabled()) return []
          return await safeGetFollowedSeries()
        })(),
        (async () => {
          return await safeGetFollowedMovies()
        })()
      ])
      setFollowedSeries(followed as any[])

      setAllLibraryVideos(allVideos)
      // Merge local progress with online stream resumes (offline-first: when the
      // same TMDB title exists locally, the local row wins and online hides).
      const TEN_DAYS_MS = 10 * 24 * 3600 * 1000
      const isFresh = (ts?: string | null) => (
        Date.now() - parseTimestamp(ts) < TEN_DAYS_MS
      )
      const localKeys = new Set(
        (cw as Video[]).filter(v => v.tmdb_id).map(v => (
          `${v.type}:${v.tmdb_id}:${v.type === 'series' ? `${v.season ?? 0}:${v.episode ?? 0}` : ''}`
        ))
      )
      const localSeriesIds = new Set(
        (cw as Video[]).filter(v => v.tmdb_id && v.type === 'series').map(v => Number(v.tmdb_id))
      )
      const { movieRows, seriesGroups } = groupOnlineStreamRows(streamHistory as any[])
      const onlineMovies = movieRows
        .filter(r => !r.completed && (Number(r.position) || 0) >= 10 && isFresh(r.updated_at))
        .map(streamRowToVideo)
        .filter(v => !v.tmdb_id || !localKeys.has(`${v.type}:${v.tmdb_id}:`))
      // One card per online series: resume in-progress ep, else jump to next
      // released episode (catalog is memory-cached 6h in main, resolved in parallel).
      const newDropIds = new Set(
        (followed as any[]).filter(f => f?.has_unseen_new).map(f => Number(f.tmdb_id))
      )
      const stampNewDrop = (card: Video | null): Video | null => {
        if (!card || !card.tmdb_id || !newDropIds.has(Number(card.tmdb_id))) return card
        return {
          ...card,
          onlineNewEpisode: true,
          tagline: card.onlineNextEpisode
            ? `${formatSeasonEpisode(card.season, card.episode)} just dropped`
            : card.tagline
        }
      }
      const onlineSeriesCards = (await Promise.all(
        seriesGroups
          .filter(g => isFresh(g.latestUpdate) && !localSeriesIds.has(g.tmdb_id))
          .map(async g => {
            const next = await resolveOnlineNextEpisode(g.tmdb_id, g.maxSeason, g.maxEpisode)
            return stampNewDrop(buildOnlineSeriesCard(g, next))
          })
      )).filter((v): v is Video => Boolean(v))
      // #3: resurface stale groups hidden by the 10-day rule when a new
      // episode dropped since the user last caught up.
      const cardTmdbIds = new Set(
        onlineSeriesCards.filter(c => c.tmdb_id).map(c => Number(c.tmdb_id))
      )
      const resurfacedCards = (await Promise.all(
        seriesGroups
          .filter(g => !isFresh(g.latestUpdate) && !localSeriesIds.has(g.tmdb_id) && !cardTmdbIds.has(g.tmdb_id) && newDropIds.has(g.tmdb_id))
          .map(async g => {
            const next = await resolveOnlineNextEpisode(g.tmdb_id, g.maxSeason, g.maxEpisode)
            return stampNewDrop(buildOnlineSeriesCard(g, next))
          })
      )).filter((v): v is Video => Boolean(v))
      // New drops outrank plain recency (the Netflix model: the hero answers
      // "what needs you now"). Among drops, most-recently-detected wins; the
      // boost expires the moment the card is opened (flag cleared).
      const dropDetectedAt = new Map([
        ...(followed as any[])
          .filter(f => f?.has_unseen_new)
          .map(f => [Number(f.tmdb_id), new Date(f.last_checked || 0).getTime()] as [number, number]),
        ...(followedMovies as any[])
          .filter(m => m?.has_unseen_drop || m?.is_released_ott)
          .map(m => [Number(m.tmdb_id), new Date(m.last_checked || 0).getTime()] as [number, number])
      ])
      // Stamp new episode drops onto local continue-watching rows
      const localCw = groupContinueWatching(cw).map(card => {
        if (card.tmdb_id && newDropIds.has(Number(card.tmdb_id))) {
          const f = (followed as any[]).find(item => Number(item.tmdb_id) === Number(card.tmdb_id))
          return {
            ...card,
            onlineNewEpisode: true,
            tagline: f && f.last_known_season && f.last_known_episode
              ? `New Episode: S${f.last_known_season} E${f.last_known_episode} just dropped`
              : card.tagline || 'New episode just dropped'
          }
        }
        return card
      })

      // Collect all TMDB IDs covered so far in localCw, onlineSeriesCards, and resurfacedCards
      const handledTmdbIds = new Set<number>()
      localCw.forEach(c => { if (c.tmdb_id) handledTmdbIds.add(Number(c.tmdb_id)) })
      onlineSeriesCards.forEach(c => { if (c.tmdb_id) handledTmdbIds.add(Number(c.tmdb_id)) })
      resurfacedCards.forEach(c => { if (c.tmdb_id) handledTmdbIds.add(Number(c.tmdb_id)) })

      // Generate standalone cards for followed series that have drops but no watch progress yet
      const freshFollowedDropCards: Video[] = (followed as any[])
        .filter(f => f?.has_unseen_new && !handledTmdbIds.has(Number(f.tmdb_id)))
        .map(f => ({
          id: Number(f.tmdb_id),
          tmdb_id: Number(f.tmdb_id),
          type: 'series' as const,
          title: f.title,
          series_name: f.title,
          poster_path: f.poster_path,
          backdrop_path: f.backdrop_path,
          overview: f.overview,
          season: f.last_known_season ?? 1,
          episode: f.last_known_episode ?? 1,
          onlineNewEpisode: true,
          onlineNextEpisode: true,
          isOnlineResume: true,
          tagline: f.last_known_season && f.last_known_episode
            ? `New Episode: S${f.last_known_season} E${f.last_known_episode} just dropped`
            : 'New episode just dropped',
          file_path: '',
          updated_at: f.last_checked || new Date().toISOString()
        }))

      // Generate standalone cards for followed movies that dropped on OTT
      const freshFollowedMovieCards: Video[] = (followedMovies as any[])
        .filter(m => (m?.is_released_ott || m?.has_unseen_drop) && !handledTmdbIds.has(Number(m.tmdb_id)))
        .map(m => ({
          id: Number(m.tmdb_id),
          tmdb_id: Number(m.tmdb_id),
          type: 'movie' as const,
          title: m.title,
          poster_path: m.poster_path,
          backdrop_path: m.backdrop_path,
          overview: m.overview,
          release_date: m.theatrical_date || undefined,
          onlineOttRelease: true,
          ottPlatform: m.ott_platform || 'OTT',
          tagline: m.ott_platform ? `Now streaming on ${m.ott_platform}` : 'Now available on OTT',
          file_path: '',
          updated_at: m.last_checked || new Date().toISOString()
        }))

      const mergedRaw = [...freshFollowedMovieCards, ...localCw, ...onlineMovies, ...onlineSeriesCards, ...resurfacedCards, ...freshFollowedDropCards]
      const seenHeroIds = new Set<string>()
      const deduplicatedMerged: Video[] = []
      for (const item of mergedRaw) {
        const key = item.tmdb_id ? `tmdb:${item.type}:${item.tmdb_id}` : `id:${item.id}`
        if (!seenHeroIds.has(key)) {
          seenHeroIds.add(key)
          deduplicatedMerged.push(item)
        }
      }

      const merged = deduplicatedMerged
        .sort((a, b) => {
          // Priority 1: Brand new episode drops & fresh OTT movie drops (unseen releases)
          const aDrop = (a.onlineNewEpisode || a.onlineOttRelease) ? 1 : 0
          const bDrop = (b.onlineNewEpisode || b.onlineOttRelease) ? 1 : 0
          if (aDrop !== bDrop) return bDrop - aDrop
          if (aDrop && bDrop) {
            const aAt = (a.tmdb_id && dropDetectedAt.get(Number(a.tmdb_id))) || 0
            const bAt = (b.tmdb_id && dropDetectedAt.get(Number(b.tmdb_id))) || 0
            if (aAt !== bAt) return bAt - aAt
          }

          // Priority 2: Recency of user interaction (most recently watched, resumed, or queued next episode)
          const aTime = parseTimestamp(a.updated_at)
          const bTime = parseTimestamp(b.updated_at)
          if (aTime !== bTime) return bTime - aTime

          return (b.id || 0) - (a.id || 0)
        })
        .slice(0, CONTINUE_WATCHING_LIMIT)
      setContinueWatching(merged)

      const moviesOnly = allVideos.filter(v => v.type === 'movie')
      setRecentMovies(groupMovieCards(moviesOnly).slice(0, 10))

      setRecentSeries(groupSeriesCards(allVideos).slice(0, 10))
    } catch (err) {
      console.error('Home local refresh error:', err)
    } finally {
      setLocalDataLoaded(true)
    }
  }, [])

  const fetchDiscoveryData = useCallback(async (force = false) => {
    const DISCOVERY_CACHE_TTL_MS = 12 * 60 * 60 * 1000 // 12 hours (optimal 12-24h refresh window)
    const isCacheFresh = (Date.now() - lastDiscoveryFetchTimeRef.current) < DISCOVERY_CACHE_TTL_MS
    const hasFullDiscoveryData = trendingMovies.length > 0 && recentlyReleasedMovies.length > 0 && upcomingMovies.length > 0
    if (!force && isCacheFresh && hasFullDiscoveryData) {
      setPendingDiscovery([])
      return
    }
    lastDiscoveryFetchTimeRef.current = Date.now()
    const request = ++discoveryRequestRef.current
    setPendingDiscovery(DISCOVERY_GROUPS)
    const markDiscoveryLoaded = (group: DiscoveryGroup) => {
      if (request === discoveryRequestRef.current) {
        setPendingDiscovery(pending => pending.filter(item => item !== group))
      }
    }

    discoveryTimersRef.current.forEach(clearTimeout)
    discoveryTimersRef.current = []

    if (force) {
      // When explicitly forced by user refresh button / shortcut, execute and await all discovery rails
      try {
        await Promise.allSettled([
          (async () => {
            const [trendingM, trendingS] = await Promise.all([
              window.api.fetchTrending('movie', true).catch(() => []),
              window.api.fetchTrending('series', true).catch(() => [])
            ])
            if (request !== discoveryRequestRef.current) return
            if (trendingM.length > 0) setTrendingMovies(trendingM)
            if (trendingS.length > 0) setTrendingSeries(trendingS)
            markDiscoveryLoaded('trending')
          })(),
          (async () => {
            const [recentM, recentS, upM, upS] = await Promise.all([
              window.api.fetchRecentlyReleased('movie', true).catch(() => []),
              window.api.fetchRecentlyReleased('series', true).catch(() => []),
              window.api.fetchUpcoming('movie', true).catch(() => []),
              window.api.fetchUpcoming('series', true).catch(() => [])
            ])
            if (request !== discoveryRequestRef.current) return
            if (recentM.length > 0) setRecentlyReleasedMovies(recentM)
            if (recentS.length > 0) setRecentlyReleasedSeries(recentS)
            if (upM.length > 0) setUpcomingMovies(upM)
            if (upS.length > 0) setUpcomingSeries(upS)
            markDiscoveryLoaded('releases')
          })(),
          (async () => {
            const [indiaMovies, indiaSeries, kdrama, anime] = await Promise.all([
              window.api.fetchTrendingIndia('movie', true).catch(() => []),
              window.api.fetchTrendingIndia('series', true).catch(() => []),
              window.api.fetchTrendingKdrama(true).catch(() => []),
              window.api.fetchTrendingAnime(true).catch(() => [])
            ])
            if (request !== discoveryRequestRef.current) return
            if (indiaMovies.length > 0) setTrendingIndiaMovies(indiaMovies)
            if (indiaSeries.length > 0) setTrendingIndiaSeries(indiaSeries)
            if (request !== discoveryRequestRef.current) return
            if (kdrama.length > 0) setTrendingKdrama(kdrama)
            if (anime.length > 0) setTrendingAnime(anime)
            markDiscoveryLoaded('regional')
          })(),
          (async () => {
            const [
              netflixM, netflixS,
              jioM, jioS,
              appleM, appleS,
              primeM, primeS
            ] = await Promise.all([
              window.api.fetchTrendingNetflix('movie', true).catch(() => []),
              window.api.fetchTrendingNetflix('series', true).catch(() => []),
              window.api.fetchTrendingJioHotstar('movie', true).catch(() => []),
              window.api.fetchTrendingJioHotstar('series', true).catch(() => []),
              window.api.fetchTrendingAppleTv('movie', true).catch(() => []),
              window.api.fetchTrendingAppleTv('series', true).catch(() => []),
              window.api.fetchTrendingPrimeVideo('movie', true).catch(() => []),
              window.api.fetchTrendingPrimeVideo('series', true).catch(() => [])
            ])
            if (request !== discoveryRequestRef.current) return
            if (netflixM.length > 0) setTrendingNetflixMovies(netflixM)
            if (netflixS.length > 0) setTrendingNetflixSeries(netflixS)
            if (jioM.length > 0) setTrendingJioHotstarMovies(jioM)
            if (jioS.length > 0) setTrendingJioHotstarSeries(jioS)
            if (appleM.length > 0) setTrendingAppleMovies(appleM)
            if (appleS.length > 0) setTrendingAppleSeries(appleS)
            if (primeM.length > 0) setTrendingPrimeMovies(primeM)
            if (primeS.length > 0) setTrendingPrimeSeries(primeS)
            markDiscoveryLoaded('providers')
          })()
        ])
      } catch (err) {
        console.error('Error during forced discovery refresh:', err)
      }
      return
    }

    // If cold start / not forced, stagger gently so initial window mount is completely fluid
    const delayTrending = 800
    const delayRecentAndUpcoming = 2000
    const delayRegional = 3400
    const delayOtt = 4800

    const tTrending = window.setTimeout(async () => {
      const [trendingM, trendingS] = await Promise.all([
        window.api.fetchTrending('movie', force).catch(() => []),
        window.api.fetchTrending('series', force).catch(() => [])
      ])
      if (request !== discoveryRequestRef.current) return
      if (trendingM.length > 0) setTrendingMovies(trendingM)
      if (trendingS.length > 0) setTrendingSeries(trendingS)
      markDiscoveryLoaded('trending')
    }, delayTrending)
    discoveryTimersRef.current.push(tTrending)

    const t0 = window.setTimeout(async () => {
      const [recentM, recentS, upM, upS] = await Promise.all([
        window.api.fetchRecentlyReleased('movie', force).catch(() => []),
        window.api.fetchRecentlyReleased('series', force).catch(() => []),
        window.api.fetchUpcoming('movie', force).catch(() => []),
        window.api.fetchUpcoming('series', force).catch(() => [])
      ])
      if (request !== discoveryRequestRef.current) return
      if (recentM.length > 0) setRecentlyReleasedMovies(recentM)
      if (recentS.length > 0) setRecentlyReleasedSeries(recentS)
      if (upM.length > 0) setUpcomingMovies(upM)
      if (upS.length > 0) setUpcomingSeries(upS)
      markDiscoveryLoaded('releases')
    }, delayRecentAndUpcoming)
    discoveryTimersRef.current.push(t0)

    const t1 = window.setTimeout(async () => {
      const [indiaMovies, indiaSeries] = await Promise.all([
        window.api.fetchTrendingIndia('movie', force).catch(() => []),
        window.api.fetchTrendingIndia('series', force).catch(() => [])
      ])
      if (request !== discoveryRequestRef.current) return
      if (indiaMovies.length > 0) setTrendingIndiaMovies(indiaMovies)
      if (indiaSeries.length > 0) setTrendingIndiaSeries(indiaSeries)

      const [kdrama, anime] = await Promise.all([
        window.api.fetchTrendingKdrama(force).catch(() => []),
        window.api.fetchTrendingAnime(force).catch(() => [])
      ])
      if (request !== discoveryRequestRef.current) return
      if (kdrama.length > 0) setTrendingKdrama(kdrama)
      if (anime.length > 0) setTrendingAnime(anime)
      markDiscoveryLoaded('regional')
    }, delayRegional)
    discoveryTimersRef.current.push(t1)

    const t2 = window.setTimeout(async () => {
      const [
        netflixM, netflixS,
        jioM, jioS,
        appleM, appleS,
        primeM, primeS
      ] = await Promise.all([
        window.api.fetchTrendingNetflix('movie', force).catch(() => []),
        window.api.fetchTrendingNetflix('series', force).catch(() => []),
        window.api.fetchTrendingJioHotstar('movie', force).catch(() => []),
        window.api.fetchTrendingJioHotstar('series', force).catch(() => []),
        window.api.fetchTrendingAppleTv('movie', force).catch(() => []),
        window.api.fetchTrendingAppleTv('series', force).catch(() => []),
        window.api.fetchTrendingPrimeVideo('movie', force).catch(() => []),
        window.api.fetchTrendingPrimeVideo('series', force).catch(() => [])
      ])
      if (request !== discoveryRequestRef.current) return
      if (netflixM.length > 0) setTrendingNetflixMovies(netflixM)
      if (netflixS.length > 0) setTrendingNetflixSeries(netflixS)
      if (jioM.length > 0) setTrendingJioHotstarMovies(jioM)
      if (jioS.length > 0) setTrendingJioHotstarSeries(jioS)
      if (appleM.length > 0) setTrendingAppleMovies(appleM)
      if (appleS.length > 0) setTrendingAppleSeries(appleS)
      if (primeM.length > 0) setTrendingPrimeMovies(primeM)
      if (primeS.length > 0) setTrendingPrimeSeries(primeS)
      markDiscoveryLoaded('providers')
    }, delayOtt)
    discoveryTimersRef.current.push(t2)
  }, [])

  const handleRefreshDiscovery = useCallback(async () => {
    if (isRefreshingDiscovery) return
    setIsRefreshingDiscovery(true)
    try {
      await Promise.all([
        fetchDiscoveryData(true),
        refreshLocalHomeData()
      ])
    } catch (err) {
      console.error('Home refresh error:', err)
    } finally {
      setIsRefreshingDiscovery(false)
    }
  }, [isRefreshingDiscovery, fetchDiscoveryData, refreshLocalHomeData])

  useEffect(() => {
    if (!isActive) return
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea') return

      if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) {
        e.preventDefault()
        handleRefreshDiscovery()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isActive, handleRefreshDiscovery])

  // #3: throttled new-episode check (max ~1/day). Runs before the home
  // refresh so fresh drop flags are visible immediately.
  const runFollowCheck = useCallback(async () => {
    try {
      if (!isOnlineProgressEnabled() || !isNewEpisodeNotifyEnabled() || !shouldRunFollowCheck()) return
      stampFollowCheck()
      const [updatedSeries, updatedMovies] = await Promise.all([
        safeCheckFollowedUpdates(),
        safeCheckFollowedMovieUpdates()
      ])
      if (updatedSeries) {
        setFollowedSeries(updatedSeries)
      }
      if (updatedSeries?.some(f => f?.has_unseen_new) || updatedMovies?.some(m => m?.has_unseen_drop)) {
        void refreshLocalHomeData()
      }
    } catch { /* best-effort */ }
  }, [refreshLocalHomeData])

  const fetchData = useCallback(async () => {
    try {
      // 1. Immediately load local SQLite data & watchlist (instant 10ms read)
      await Promise.all([
        refreshLocalHomeData(),
        window.api.getWatchlist().then(setWatchlistItems).catch(console.error)
      ])

      // 2. Trigger discovery fetch (skipped if cached snapshot is fresh)
      void fetchDiscoveryData()

      // 3. Defer followed series episode check so it never blocks app opening
      window.setTimeout(() => {
        void runFollowCheck()
      }, 3500)
    } catch (err) {
      console.error('Home fetchData error:', err)
    }
  }, [fetchDiscoveryData, refreshLocalHomeData, runFollowCheck])

  useEffect(() => {
    fetchData()
    const cleanupLibraryUpdates = window.api.onLibraryUpdated(refreshLocalHomeData)

    const handleFollowToast = (event: Event) => {
      const detail = (event as CustomEvent).detail
      if (detail && typeof detail === 'object') {
        const drop = detail.dropSeason != null && detail.dropEpisode != null
          ? ` — ${formatSeasonEpisode(detail.dropSeason, detail.dropEpisode)} just dropped`
          : ' — new episodes will be flagged here'
        setFollowToast(`Following ${detail.title || 'series'}${drop}`)
        return
      }
      setFollowToast(detail ? `Following ${detail} — new episodes will be flagged here` : 'Following series — new episodes will be flagged here')
    }
    window.addEventListener(FOLLOW_TOAST_EVENT, handleFollowToast)

    return () => {
      discoveryRequestRef.current += 1
      discoveryTimersRef.current.forEach(clearTimeout)
      discoveryTimersRef.current = []
      cleanupLibraryUpdates()
      window.removeEventListener(FOLLOW_TOAST_EVENT, handleFollowToast)
    }
  }, [fetchData, refreshLocalHomeData])

  useEffect(() => {
    if (!followToast) return
    const timer = window.setTimeout(() => setFollowToast(null), 5000)
    return () => window.clearTimeout(timer)
  }, [followToast])

  useEffect(() => {
    if (!didRunInitialRefreshRef.current) {
      didRunInitialRefreshRef.current = true
      return
    }

    refreshLocalHomeData()
  }, [refreshKey, refreshLocalHomeData])

  useEffect(() => {
    searchCacheRef.current.clear()
  }, [allLibraryVideos, watchlistItems])

  useEffect(() => {
    let idleTask: number | undefined
    const saveSnapshot = () => {
      writeHomeSnapshot({
        continueWatching,
        recentMovies,
        recentSeries,
        trendingMovies,
        trendingSeries,
        recentlyReleasedMovies,
        recentlyReleasedSeries,
        upcomingMovies,
        upcomingSeries,
        trendingIndiaMovies,
        trendingIndiaSeries,
        trendingKdrama,
        trendingAnime,
        trendingNetflixMovies,
        trendingNetflixSeries,
        trendingJioHotstarMovies,
        trendingJioHotstarSeries,
        trendingAppleMovies,
        trendingAppleSeries,
        trendingPrimeMovies,
        trendingPrimeSeries
      })
    }
    const timer = window.setTimeout(() => {
      idleTask = window.requestIdleCallback(saveSnapshot, { timeout: 2000 })
    }, 600)

    return () => {
      window.clearTimeout(timer)
      if (idleTask !== undefined) window.cancelIdleCallback(idleTask)
    }
  }, [continueWatching, recentMovies, recentSeries, trendingMovies, trendingSeries, recentlyReleasedMovies, recentlyReleasedSeries, upcomingMovies, upcomingSeries, trendingIndiaMovies, trendingIndiaSeries, trendingKdrama, trendingAnime, trendingNetflixMovies, trendingNetflixSeries, trendingJioHotstarMovies, trendingJioHotstarSeries, trendingAppleMovies, trendingAppleSeries, trendingPrimeMovies, trendingPrimeSeries])

  useEffect(() => {
    if (!isActive || !headerTools || librarySearchRequest === handledSearchRequest.current) return
    handledSearchRequest.current = librarySearchRequest
    searchInputRef.current?.focus({ preventScroll: true })
    setIsSearchOpen(true)
  }, [librarySearchRequest, isActive, headerTools])

  useEffect(() => {
    if (!isActive) setIsSearchOpen(false)
  }, [isActive])

  useEffect(() => {
    if (!isActive || !isSearchOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      if (!searchBoxRef.current?.contains(event.target as Node)) setIsSearchOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !searchBoxRef.current?.contains(document.activeElement)) return
      searchInputRef.current?.focus({ preventScroll: true })
      setIsSearchOpen(false)
    }

    window.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isActive, isSearchOpen])

  const [resumingOnlineKey, setResumingOnlineKey] = useState<string | null>(null)

  const clearNewDropFlag = (tmdbId?: number | null) => {
    if (!tmdbId) return
    void safeMarkFollowedSeen(tmdbId)
    setFollowedSeries(prev => prev.map(f => (
      Number(f.tmdb_id) === Number(tmdbId) ? { ...f, has_unseen_new: 0 } : f
    )))
    setContinueWatching(prev => prev.map(v => (
      v.tmdb_id && Number(v.tmdb_id) === Number(tmdbId) && v.isOnlineResume
        ? { ...v, onlineNewEpisode: false }
        : v
    )))
  }

  const handleOnlineResume = async (video: Video) => {
    if (!video.tmdb_id) {
      onShowDetail(video)
      return
    }
    if (video.onlineNewEpisode) clearNewDropFlag(video.tmdb_id)
    const key = getOnlineResumeKey(video)
    if (resumingOnlineKey) return
    setResumingOnlineKey(key)
    try {
      const played = await resumeOnlineStream({
        tmdb_id: video.tmdb_id,
        media_type: video.type as 'movie' | 'series',
        season: video.season ?? null,
        episode: video.episode ?? null,
        title: video.type === 'series' && video.series_name ? video.series_name : video.title,
        release_year: video.release_year ?? null,
        position: video.last_watched_time || 0,
        poster_path: video.poster_path ?? null,
        backdrop_path: video.backdrop_path ?? null,
        overview: video.overview ?? null,
        source_magnet: video.sourceMagnet ?? null,
        file_index: video.fileIndex ?? null
      })
      onPlay(played)
    } catch (err) {
      console.warn('[StreamResume] one-click resume failed, opening detail:', err)
      onShowDetail(video)
    } finally {
      setResumingOnlineKey(null)
    }
  }

  const handlePlayFromHome = (video: Video) => {
    if (video.onlineOttRelease && video.tmdb_id) {
      void safeUnfollowMovie(video.tmdb_id)
      void safeMarkFollowedMovieSeen(video.tmdb_id)
      setContinueWatching(prev => prev.filter(c => Number(c.tmdb_id) !== Number(video.tmdb_id)))
      onShowDetail(video)
      return
    }
    if (video.isOnlineResume) {
      void handleOnlineResume(video)
      return
    }
    if (!video.file_path && !video.streamSourceId && !video.streamUrl) {
      onShowDetail(video)
      return
    }
    onPlay(video)
  }

  const handleShowDetailFromHome = (video: Video) => {
    if (video.onlineNewEpisode) clearNewDropFlag(video.tmdb_id)
    if (video.onlineOttRelease && video.tmdb_id) {
      void safeUnfollowMovie(video.tmdb_id)
      void safeMarkFollowedMovieSeen(video.tmdb_id)
      setContinueWatching(prev => prev.filter(c => Number(c.tmdb_id) !== Number(video.tmdb_id)))
    }
    onShowDetail(video)
  }

  useEffect(() => {
    const query = searchQuery.trim()

    if (!isSearchOpen || query.length < 2) {
      setSearchResults([])
      setIsSearching(false)
      setSearchError(null)
      return
    }

    const normalizedQuery = query.toLowerCase()
    const cached = searchCacheRef.current.get(normalizedQuery)
    if (cached) {
      setSearchResults(cached)
      setIsSearching(false)
      setSearchError(null)
      return
    }

    // 1. Immediately compute instant local & watchlist matches (0ms response time)
    const groupedSeries = groupSeriesCards(allLibraryVideos)
    const groupedMovies = groupMovieCards(allLibraryVideos)
    const localSearchInventory = [
      ...groupedMovies,
      ...groupedSeries,
      ...allLibraryVideos.filter(video => video.type === 'video')
    ]
    const localMatches: SearchResultVideo[] = localSearchInventory
      .filter(video => videoMatchesQuery(video, query))
      .slice(0, 5)
      .map(video => ({
        ...video,
        searchAvailability: 'local',
        searchLabel: video.type === 'series'
          ? `${video.episode_count || 1} ${(video.episode_count || 1) === 1 ? 'episode' : 'episodes'} in library`
          : (video.version_count || 1) > 1
            ? `${video.version_count} versions in library`
            : video.is_watchlist ? 'Library + Watchlist' : 'In Library'
      }))

    const watchlistMatches: SearchResultVideo[] = watchlistItems
      .filter(video => videoMatchesQuery(video, query))
      .slice(0, 5)
      .map(video => ({
        ...video,
        searchAvailability: video.isExternal ? 'watchlist' : 'local',
        searchLabel: video.isExternal ? 'In Watchlist' : 'Library + Watchlist',
        is_watchlist: true
      }))

    const instantMatches = [...localMatches, ...watchlistMatches]
    if (instantMatches.length > 0) {
      setSearchResults(instantMatches)
    }

    let cancelled = false
    setIsSearching(true)
    setSearchError(null)

    const timer = window.setTimeout(async () => {
      try {
        const rawResults = await window.api.searchTMDB(query)
        if (cancelled) return

        const onlineMatches: SearchResultVideo[] = (rawResults || [])
          .filter((item: any) => item.media_type === 'movie' || item.media_type === 'tv')
          .map(mapTmdbSearchResult)
          .filter((video: Video) => Boolean(video.title && video.tmdb_id))
          .map((video: Video) => {
            const localMatch = localSearchInventory.find(candidate => sameTmdbTitle(candidate, video))
            if (localMatch) {
              return {
                ...localMatch,
                searchAvailability: 'local',
                searchLabel: localMatch.type === 'series'
                  ? `${localMatch.episode_count || 1} ${(localMatch.episode_count || 1) === 1 ? 'episode' : 'episodes'} in library`
                  : (localMatch.version_count || 1) > 1
                    ? `${localMatch.version_count} versions in library`
                    : localMatch.is_watchlist ? 'Library + Watchlist' : 'In Library'
              } as SearchResultVideo
            }

            const watchlistMatch = watchlistItems.find(candidate => sameTmdbTitle(candidate, video))
            if (watchlistMatch) {
              return {
                ...video,
                ...watchlistMatch,
                searchAvailability: 'watchlist',
                searchLabel: 'In Watchlist',
                is_watchlist: true
              } as SearchResultVideo
            }

            return {
              ...video,
              searchAvailability: 'online',
              searchLabel: 'Online'
            } as SearchResultVideo
          })

        const seen = new Set<string>()
        const mapped = [...localMatches, ...watchlistMatches, ...onlineMatches]
          .filter(video => {
            const key = getSearchResultKey(video)
            if (seen.has(key)) return false
            seen.add(key)
            return true
          })
          .slice(0, 10)

        searchCacheRef.current.set(normalizedQuery, mapped)
        setSearchResults(mapped)
      } catch (err) {
        console.error('Home search error:', err)
        if (!cancelled && instantMatches.length === 0) {
          setSearchError('Search is unavailable right now.')
          setSearchResults([])
        }
      } finally {
        if (!cancelled) setIsSearching(false)
      }
    }, 150)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [searchQuery, isSearchOpen, allLibraryVideos, watchlistItems])

  const warmSearchResult = (video: SearchResultVideo) => {
    const poster = getImageUrl(video.poster_path)
    const backdrop = getImageUrl(video.backdrop_path)
    for (const src of [poster, backdrop]) {
      if (!src) continue
      const image = new Image()
      image.src = src
    }
  }

  const openSearchResult = (video: SearchResultVideo) => {
    warmSearchResult(video)
    setIsSearchOpen(false)
    // Reset search so returning from the detail screen starts fresh
    // instead of showing the previous query's results.
    setSearchQuery('')
    setSearchResults([])
    setIsSearching(false)
    setSearchError(null)
    onShowDetail(video)
  }

  const saveToWatchlist = async (video: SearchResultVideo) => {
    if (savingWatchlist) return
    setSavingWatchlist(true)
    try {
      if (video.isExternal || video.id < 0) {
        await window.api.addToWatchlistExternal({ ...video, category: 'Watchlist' })
      } else {
        await window.api.addLocalToWatchlist(video.id, 'Watchlist')
      }

      const updated = await window.api.getWatchlist()
      setWatchlistItems(updated)
      setIsSearchOpen(false)
      setSearchQuery('')
      setSearchResults([])
    } catch (err) {
      console.error('[Home] Watchlist save failed:', err)
    } finally {
      setSavingWatchlist(false)
    }
  }

  const handleAddMediaFolderFromHome = async () => {
    if (homeFolderScanPath) return

    const folderPath = await window.api.selectFolder()
    if (!folderPath) return

    setHomeFolderScanPath(folderPath)
    try {
      await window.api.scanFolder(folderPath)
      await refreshLocalHomeData()
    } catch (err) {
      console.error('[Home] Add media folder failed:', err)
    } finally {
      setHomeFolderScanPath(null)
    }
  }

  const openWatchProvider = (video: Video) => {
    const title = encodeURIComponent(getSearchTitle(video))
    const provider = video.ottPlatform?.toLowerCase() || ''
    const url = provider.includes('netflix')
      ? 'https://www.netflix.com/search?q=' + title
      : provider.includes('prime')
        ? 'https://www.primevideo.com/search/ref=atv_nb_sr?phrase=' + title
        : provider.includes('hotstar')
          ? 'https://www.hotstar.com/in/explore?search_query=' + title
          : 'https://www.google.com/search?q=' + encodeURIComponent(getSearchTitle(video) + ' watch on ' + video.ottPlatform)
    window.api.openExternalUrl?.(url)
    if (video.tmdb_id) {
      void safeUnfollowMovie(video.tmdb_id)
      void safeMarkFollowedMovieSeen(video.tmdb_id)
    }
  }

  const hasContinueWatching = continueWatching.length > 0
  const hasRecentMovies = recentMovies.length > 0
  const hasRecentSeries = recentSeries.length > 0
  const hasAnyLocalContent = hasContinueWatching || hasRecentMovies || hasRecentSeries
  const showLocalEmptyState = localDataLoaded && !hasAnyLocalContent
  const showRecentPlaceholders = !localDataLoaded
  const fallbackHeroItems = [...recentMovies, ...recentSeries].slice(0, TRENDING_RAIL_LIMIT)
  const heroItems = hasContinueWatching ? continueWatching : fallbackHeroItems
  const showHero = heroItems.length > 0
  const onlineWatchCount = continueWatching.filter(video => video.isOnlineResume || video.onlineOttRelease || video.isExternal).length
  const heroSource = onlineWatchCount === 0 ? 'offline'
    : onlineWatchCount === continueWatching.length ? 'online' : undefined
  const heroTitle = hasContinueWatching ? 'Continue Watching' : 'Your Library'

  return (
    <div>
      {isActive && headerTools && createPortal(
        <div
          className="home-topbar-tools relative min-w-0"
          ref={searchBoxRef}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setIsSearchOpen(false)
          }}
        >
          <div className="workspace-home-search flex h-11 items-center gap-2.5 rounded-xl border px-3">
            <SearchIcon size={17} className="shrink-0 text-muted" aria-hidden="true" />

            <input
              ref={searchInputRef}
              value={searchQuery}
              onFocus={() => setIsSearchOpen(true)}
              onClick={() => setIsSearchOpen(true)}
              onChange={(event) => {
                setSearchQuery(event.target.value)
                setIsSearchOpen(true)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && isSearchOpen && searchResults[0]) {
                  event.preventDefault()
                  openSearchResult(searchResults[0])
                }
              }}
              aria-label="Search movies or series"
              placeholder="Search library"
              aria-keyshortcuts="Control+K Meta+K"
              className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-muted"
            />

            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                className="workspace-inline-action flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:text-text"
                onClick={() => {
                  setSearchQuery('')
                  setSearchResults([])
                  searchInputRef.current?.focus()
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>

          {isSearchOpen && searchQuery.trim().length > 0 && (
            <div className="hero-search-dropdown workspace-search-results surface-enter absolute right-0 top-full z-50 mt-2 flex max-h-[min(460px,calc(100vh-100px))] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#070a0f]/95 shadow-xl backdrop-blur-xl">
              <div className="shrink-0 border-b border-white/10 px-4 py-3" role="status">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-muted">{isSearching ? 'Searching…' : 'Search results'}</p>
                  {isSearching && <Loader2 size={15} className="animate-spin text-primary" aria-hidden="true" />}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-2.5 pb-8 scrollbar-thin overscroll-contain">
                {searchQuery.trim().length < 2 ? (
                  <div className="flex min-h-[150px] items-center justify-center px-6 text-center">
                    <p className="text-sm text-muted">
                      Enter at least two characters
                    </p>
                  </div>
                ) : searchResults.length > 0 ? (
                  <div className="space-y-2 pb-2">
                    {searchResults.map(result => (
                      <SearchResultCard
                        key={getSearchResultKey(result)}
                        video={result}
                        onSelect={openSearchResult}
                        onWarm={warmSearchResult}
                        onAddToWatchlist={saveToWatchlist}
                      />
                    ))}
                  </div>
                ) : isSearching ? (
                  <div className="space-y-2 pb-2">
                    {[1, 2, 3].map(item => (
                      <div key={item} className="flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.03] p-2.5">
                        <div className="h-[92px] w-[62px] rounded-xl skeleton" />
                        <div className="flex-1 space-y-3">
                          <div className="h-3 w-24 rounded-full skeleton" />
                          <div className="h-4 w-44 rounded-full skeleton" />
                          <div className="h-3 w-full rounded-full skeleton" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex min-h-[150px] items-center justify-center px-6 text-center">
                    <p className="text-sm text-muted">
                      {searchError || 'No matching titles found'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>,
        headerTools
      )}
      <section className="workspace-feature">
        <div className="workspace-home-hero mx-auto max-w-[1600px]">
          <h1 className="home-feature-title home-source-title">
            {heroTitle}
            {heroSource && <HomeSourceIcon source={heroSource} />}
          </h1>
          {showHero ? (
            <WatchFeature
              key={heroTitle}
              items={heroItems}
              onPlay={handlePlayFromHome}
              onShowDetail={handleShowDetailFromHome}
              onOpenProvider={openWatchProvider}
              resumingKey={resumingOnlineKey}
            />
          ) : showLocalEmptyState ? (
            <div className="workspace-library-setup home-feature-empty relative overflow-hidden p-6 sm:p-10">
              <Film className="workspace-library-art pointer-events-none absolute" strokeWidth={0.7} aria-hidden="true" />
              <div className="relative max-w-lg">
                <span className="workspace-heading-icon mb-5"><FolderPlus size={22} aria-hidden="true" /></span>
                <h2 className="workspace-title text-balance">
                  Build your library
                </h2>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
                  Add a folder with movies, shows, or videos. MyCinema will find your files and add them to your library.
                </p>
                <button
                  onClick={handleAddMediaFolderFromHome}
                  disabled={Boolean(homeFolderScanPath)}
                  className="workspace-primary-action mt-6"
                >
                  {homeFolderScanPath ? <Loader2 size={16} className="animate-spin" /> : <FolderPlus size={16} />}
                  {homeFolderScanPath ? 'Scanning folder…' : 'Add media folder'}
                </button>
                {homeFolderScanPath && (
                  <p className="max-w-lg truncate text-[11px] font-semibold text-white/35">
                    {homeFolderScanPath}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="workspace-library-setup home-feature-empty flex items-center justify-center" role="status">
              <span className="flex items-center gap-2 text-sm text-muted"><Loader2 size={17} className="animate-spin" /> Loading library…</span>
            </div>
          )}
        </div>
      </section>

      <HomeSections sections={{
        'library-movies': (<>
          <HomeSectionHeader
            title="Your Library Movies"
            viewAll={() => onNavigate('movies')}
          />
          {hasRecentMovies ? (
            <div className="workspace-poster-grid pt-2">
              {recentMovies.slice(0, 6).map(video => (
                <VideoCard key={video.id} video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              ))}
            </div>
          ) : showRecentPlaceholders ? (
            <div className="workspace-poster-grid">
              {[1,2,3,4,5,6].map(i => (
                <VideoCardSkeleton key={i} />
              ))}
            </div>
          ) : (
            <div className="flex min-h-[150px] items-center justify-center rounded-2xl border border-white/5 bg-white/[0.025] text-center">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-white/22">No movies added yet</p>
            </div>
          )}
        </>),

        'library-series': (<>
          <HomeSectionHeader
            title="Your Library Series"
            viewAll={() => onNavigate('series')}
          />
          {hasRecentSeries ? (
            <div className="workspace-poster-grid pt-2">
              {recentSeries.slice(0, 6).map(video => (
                <VideoCard key={video.id} video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              ))}
            </div>
          ) : showRecentPlaceholders ? (
            <div className="workspace-poster-grid">
              {[1,2,3,4,5,6].map(i => (
                <div key={i} className="aspect-[2/3] bg-white/5 rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="flex min-h-[150px] items-center justify-center rounded-2xl border border-white/5 bg-white/[0.025] text-center">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-white/22">No series added yet</p>
            </div>
          )}
        </>),

        'trending-movies': (<>
          <HomeSectionHeader title="Trending Movies" canViewAll={displayedTrendingMovies.length > 0} />
          {(displayedTrendingMovies.length > 0 || pendingDiscovery.includes('trending')) && (
            <HorizontalScrollRow ref={globalMoviesRef} contentClassName="gap-5">
              {displayedTrendingMovies.map(video => (
                <div
                  key={video.tmdb_id || video.id}
                  className={POSTER_RAIL_CARD_CLASS}
                >
                  <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
                </div>
              ))}
              {displayedTrendingMovies.length === 0 && pendingDiscovery.includes('trending') && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
                <div key={i} className={POSTER_RAIL_CARD_CLASS}>
                  <VideoCardSkeleton />
                </div>
              ))}
            </HorizontalScrollRow>
          )}
          {displayedTrendingMovies.length === 0 && !pendingDiscovery.includes('trending') && (
            <div className="workspace-rail-empty flex flex-wrap items-center justify-between gap-3">
              <p role="status">Trending movies are temporarily unavailable.</p>
              <button type="button" className="workspace-secondary-action" onClick={handleRefreshDiscovery} disabled={isRefreshingDiscovery}>
                <RefreshCw size={15} /> Retry
              </button>
            </div>
          )}
        </>),

        'trending-series': pendingDiscovery.includes('trending') || trendingSeries.length > 0 ? (<>
          <HomeSectionHeader title="Global Trending Series" />
          <HorizontalScrollRow ref={globalSeriesRef} contentClassName="gap-5">
            {displayedTrendingSeries.map(video => (
              <div
                key={video.tmdb_id || video.id}
                className={POSTER_RAIL_CARD_CLASS}
              >
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {displayedTrendingSeries.length === 0 && trendingSeries.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCardSkeleton />
              </div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'recent-movies': pendingDiscovery.includes('releases') || recentlyReleasedMovies.length > 0 ? (<>
          <HomeSectionHeader
            title="Recently Released Movies"
            action={
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1 text-[11px] font-bold">
                <button
                  onClick={() => setRecentMovieFilter('all')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    recentMovieFilter === 'all'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  All Recent
                </button>
                <button
                  onClick={() => setRecentMovieFilter('indian')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    recentMovieFilter === 'indian'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Indian Cinema
                </button>
                <button
                  onClick={() => setRecentMovieFilter('international')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    recentMovieFilter === 'international'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  International
                </button>
              </div>
            }
          />
          <HorizontalScrollRow ref={recentlyReleasedMoviesRef} contentClassName="gap-5">
            {displayedRecentMovies.map(video => (
              <div
                key={video.tmdb_id || video.id}
                className={POSTER_RAIL_CARD_CLASS}
              >
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {displayedRecentMovies.length === 0 && recentlyReleasedMovies.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCardSkeleton />
              </div>
            ))}
            {displayedRecentMovies.length === 0 && recentlyReleasedMovies.length > 0 && (
              <div className="py-8 text-xs font-semibold text-white/50">
                No recent movies found for this filter.
              </div>
            )}
          </HorizontalScrollRow>
        </>) : null,

        'recent-series': pendingDiscovery.includes('releases') || recentlyReleasedSeries.length > 0 ? (<>
          <HomeSectionHeader
            title="Recently Released Series"
            action={
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1 text-[11px] font-bold">
                <button
                  onClick={() => setRecentSeriesFilter('all')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    recentSeriesFilter === 'all'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  All Recent
                </button>
                <button
                  onClick={() => setRecentSeriesFilter('indian')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    recentSeriesFilter === 'indian'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Indian Series
                </button>
                <button
                  onClick={() => setRecentSeriesFilter('international')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    recentSeriesFilter === 'international'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  International
                </button>
              </div>
            }
          />
          <HorizontalScrollRow ref={recentlyReleasedSeriesRef} contentClassName="gap-5">
            {displayedRecentSeries.map(video => (
              <div
                key={video.tmdb_id || video.id}
                className={POSTER_RAIL_CARD_CLASS}
              >
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {displayedRecentSeries.length === 0 && recentlyReleasedSeries.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCardSkeleton />
              </div>
            ))}
            {displayedRecentSeries.length === 0 && recentlyReleasedSeries.length > 0 && (
              <div className="py-8 text-xs font-semibold text-white/50">
                No recent series found for this filter.
              </div>
            )}
          </HorizontalScrollRow>
        </>) : null,

        'upcoming-movies': pendingDiscovery.includes('releases') || upcomingMovies.length > 0 ? (<>
          <HomeSectionHeader
            title="Upcoming Movies"
            action={
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1 text-[11px] font-bold">
                <button
                  onClick={() => setUpcomingMovieFilter('all')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    upcomingMovieFilter === 'all'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  All Upcoming
                </button>
                <button
                  onClick={() => setUpcomingMovieFilter('indian')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    upcomingMovieFilter === 'indian'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Indian Cinema
                </button>
                <button
                  onClick={() => setUpcomingMovieFilter('international')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    upcomingMovieFilter === 'international'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  International
                </button>
              </div>
            }
          />
          <HorizontalScrollRow ref={upcomingMoviesRef} contentClassName="gap-5">
            {displayedUpcomingMovies.map(video => (
              <div
                key={video.tmdb_id || video.id}
                className={POSTER_RAIL_CARD_CLASS}
              >
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {displayedUpcomingMovies.length === 0 && upcomingMovies.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCardSkeleton />
              </div>
            ))}
            {displayedUpcomingMovies.length === 0 && upcomingMovies.length > 0 && (
              <div className="py-8 text-xs font-semibold text-white/50">
                No upcoming movies found for this filter.
              </div>
            )}
          </HorizontalScrollRow>
        </>) : null,

        'upcoming-series': pendingDiscovery.includes('releases') || upcomingSeries.length > 0 ? (<>
          <HomeSectionHeader
            title="Upcoming Series"
            action={
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1 text-[11px] font-bold">
                <button
                  onClick={() => setUpcomingSeriesFilter('all')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    upcomingSeriesFilter === 'all'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  All Upcoming
                </button>
                <button
                  onClick={() => setUpcomingSeriesFilter('indian')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    upcomingSeriesFilter === 'indian'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Indian Series
                </button>
                <button
                  onClick={() => setUpcomingSeriesFilter('international')}
                  className={`rounded-lg px-2.5 py-1 transition-all ${
                    upcomingSeriesFilter === 'international'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  International
                </button>
              </div>
            }
          />
          <HorizontalScrollRow ref={upcomingSeriesRef} contentClassName="gap-5">
            {displayedUpcomingSeries.map(video => (
              <div
                key={video.tmdb_id || video.id}
                className={POSTER_RAIL_CARD_CLASS}
              >
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {displayedUpcomingSeries.length === 0 && upcomingSeries.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCardSkeleton />
              </div>
            ))}
            {displayedUpcomingSeries.length === 0 && upcomingSeries.length > 0 && (
              <div className="py-8 text-xs font-semibold text-white/50">
                No upcoming series found for this filter.
              </div>
            )}
          </HorizontalScrollRow>
        </>) : null,

        'india-movies': pendingDiscovery.includes('regional') || trendingIndiaMovies.length > 0 ? (<>
          <HomeSectionHeader title="Indian Trending Movies" />
          <HorizontalScrollRow ref={indiaMoviesRef} contentClassName="gap-5">
            {trendingIndiaMovies.map(video => (
              <div
                key={video.tmdb_id || video.id}
                className={POSTER_RAIL_CARD_CLASS}
              >
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingIndiaMovies.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCardSkeleton />
              </div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'india-series': pendingDiscovery.includes('regional') || trendingIndiaSeries.length > 0 ? (<>
          <HomeSectionHeader title="Indian Trending Series" />
          <HorizontalScrollRow ref={indiaSeriesRef} contentClassName="gap-5">
            {trendingIndiaSeries.map(video => (
              <div
                key={video.tmdb_id || video.id}
                className={POSTER_RAIL_CARD_CLASS}
              >
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingIndiaSeries.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCardSkeleton />
              </div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'kdramas': pendingDiscovery.includes('regional') || trendingKdrama.length > 0 ? (<>
          <HomeSectionHeader title="Trending Kdramas" />
          <HorizontalScrollRow ref={kdramaRef} contentClassName="gap-5">
            {trendingKdrama.map(video => (
              <div
                key={video.tmdb_id || video.id}
                className={POSTER_RAIL_CARD_CLASS}
              >
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingKdrama.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCardSkeleton />
              </div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'anime': pendingDiscovery.includes('regional') || trendingAnime.length > 0 ? (<>
          <HomeSectionHeader title="Trending Animes" />
          <HorizontalScrollRow ref={animeRef} contentClassName="gap-5">
            {trendingAnime.map(video => (
              <div
                key={video.tmdb_id || video.id}
                className={POSTER_RAIL_CARD_CLASS}
              >
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingAnime.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCardSkeleton />
              </div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'netflix-movies': pendingDiscovery.includes('providers') || trendingNetflixMovies.length > 0 ? (<>
          <HomeSectionHeader title="Netflix Movies" />
          <HorizontalScrollRow ref={netflixMoviesRef} contentClassName="gap-5">
            {trendingNetflixMovies.map(video => (
              <div key={video.tmdb_id || video.id} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingNetflixMovies.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}><VideoCardSkeleton /></div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'netflix-series': pendingDiscovery.includes('providers') || trendingNetflixSeries.length > 0 ? (<>
          <HomeSectionHeader title="Netflix Series" />
          <HorizontalScrollRow ref={netflixSeriesRef} contentClassName="gap-5">
            {trendingNetflixSeries.map(video => (
              <div key={video.tmdb_id || video.id} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingNetflixSeries.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}><VideoCardSkeleton /></div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'hotstar-movies': pendingDiscovery.includes('providers') || trendingJioHotstarMovies.length > 0 ? (<>
          <HomeSectionHeader title="JioHotstar Movies" />
          <HorizontalScrollRow ref={jioHotstarMoviesRef} contentClassName="gap-5">
            {trendingJioHotstarMovies.map(video => (
              <div key={video.tmdb_id || video.id} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingJioHotstarMovies.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}><VideoCardSkeleton /></div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'hotstar-series': pendingDiscovery.includes('providers') || trendingJioHotstarSeries.length > 0 ? (<>
          <HomeSectionHeader title="JioHotstar Series" />
          <HorizontalScrollRow ref={jioHotstarSeriesRef} contentClassName="gap-5">
            {trendingJioHotstarSeries.map(video => (
              <div key={video.tmdb_id || video.id} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingJioHotstarSeries.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}><VideoCardSkeleton /></div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'apple-movies': pendingDiscovery.includes('providers') || trendingAppleMovies.length > 0 ? (<>
          <HomeSectionHeader title="Apple TV Movies" />
          <HorizontalScrollRow ref={appleMoviesRef} contentClassName="gap-5">
            {trendingAppleMovies.map(video => (
              <div key={video.tmdb_id || video.id} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingAppleMovies.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}><VideoCardSkeleton /></div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'apple-series': pendingDiscovery.includes('providers') || trendingAppleSeries.length > 0 ? (<>
          <HomeSectionHeader title="Apple TV Series" />
          <HorizontalScrollRow ref={appleSeriesRef} contentClassName="gap-5">
            {trendingAppleSeries.map(video => (
              <div key={video.tmdb_id || video.id} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingAppleSeries.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}><VideoCardSkeleton /></div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'prime-movies': pendingDiscovery.includes('providers') || trendingPrimeMovies.length > 0 ? (<>
          <HomeSectionHeader title="Prime Video Movies" />
          <HorizontalScrollRow ref={primeMoviesRef} contentClassName="gap-5">
            {trendingPrimeMovies.map(video => (
              <div key={video.tmdb_id || video.id} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingPrimeMovies.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}><VideoCardSkeleton /></div>
            ))}
          </HorizontalScrollRow>
        </>) : null,

        'prime-series': pendingDiscovery.includes('providers') || trendingPrimeSeries.length > 0 ? (<>
          <HomeSectionHeader title="Prime Video Series" />
          <HorizontalScrollRow ref={primeSeriesRef} contentClassName="gap-5">
            {trendingPrimeSeries.map(video => (
              <div key={video.tmdb_id || video.id} className={POSTER_RAIL_CARD_CLASS}>
                <VideoCard video={video} onPlay={handlePlayFromHome} onShowDetail={handleShowDetailFromHome} />
              </div>
            ))}
            {trendingPrimeSeries.length === 0 && Array.from({ length: 6 }, (_, i) => i + 1).map(i => (
              <div key={i} className={POSTER_RAIL_CARD_CLASS}><VideoCardSkeleton /></div>
            ))}
          </HorizontalScrollRow>
        </>) : null,
      }} />

      {/* Follow confirmation toast */}
      {followToast && (
        <div className="pointer-events-none fixed bottom-8 left-1/2 z-[90] -translate-x-1/2">
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-white/10 bg-[#0b111c]/95 px-5 py-3.5 shadow-[0_24px_70px_rgba(0,0,0,0.6)] backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 duration-300">
            <Bell size={16} className="shrink-0 text-sky-300" />
            <p className="whitespace-nowrap text-[12px] font-bold text-white/85">{followToast}</p>
            <button
              aria-label="Dismiss"
              onClick={() => setFollowToast(null)}
              className="ml-1 rounded-lg p-1 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

    </div>
  )
}

export default React.memo(Home)
