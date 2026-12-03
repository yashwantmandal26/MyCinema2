import fs from 'fs'
import path from 'path'
import {
  addVideo, deleteVideo, getDownloadById, getDownloadByTorrentName, getIndexedVideoPaths,
  getSeriesArtwork, getVideoByFilePath, getVideoById, removeVideosUnderPath,
  updateScannedVideoDuration, updateVideoMetadata
} from './db'
import { fetchTmdbMetadata } from './tmdb'
import ffmpeg from 'fluent-ffmpeg'

import { app, BrowserWindow } from 'electron'

// Set ffmpeg/ffprobe paths
const isDev = !app.isPackaged
const ffmpegPath = isDev 
  ? path.join(app.getAppPath(), 'node_modules', 'ffmpeg-static', 'ffmpeg.exe') 
  : path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'ffmpeg-static', 'ffmpeg.exe')
  
const ffprobePath = isDev 
  ? path.join(app.getAppPath(), 'node_modules', 'ffprobe-static', 'bin', 'win32', 'x64', 'ffprobe.exe')
  : path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'ffprobe-static', 'bin', 'win32', 'x64', 'ffprobe.exe')

ffmpeg.setFfprobePath(ffprobePath)
ffmpeg.setFfmpegPath(ffmpegPath)

const VIDEO_EXTENSIONS = new Set(['.mp4', '.mkv', '.avi', '.mov', '.webm', '.flv', '.wmv', '.mpg', '.mpeg', '.mpe', '.mpv', '.m2v', '.m4v', '.ts', '.m2ts', '.mts', '.vob', '.rm', '.rmvb', '.asf', '.ogv', '.3gp', '.3g2', '.amv', '.nsv', '.roq', '.svi', '.divx', '.xvid', '.dat', '.f4v', '.f4p'])

export function isVideoFilePath(filePath?: string | null) {
  return Boolean(filePath && VIDEO_EXTENSIONS.has(path.extname(filePath).toLowerCase()))
}

function normalizeVideoPath(filePath: string) {
  return path.resolve(filePath).toLowerCase()
}

function relativeInside(root: string, target: string): string | null {
  const relative = path.relative(root, target)
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return null
  return relative
}

function sendLibraryUpdated() {
  BrowserWindow.getAllWindows().forEach(w => {
    try {
      if (!w.isDestroyed() && !w.webContents.isDestroyed()) {
        w.webContents.send('library-updated')
      }
    } catch {}
  })
}

let libraryUpdateTimer: ReturnType<typeof setTimeout> | undefined

function scheduleLibraryUpdate() {
  if (libraryUpdateTimer) return
  libraryUpdateTimer = setTimeout(() => {
    libraryUpdateTimer = undefined
    sendLibraryUpdated()
  }, 125)
}

async function getVideoDuration(filePath: string): Promise<number> {
  return new Promise((resolve) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) {
        console.error(`Error probing file ${filePath}:`, err)
        resolve(0)
      } else {
        resolve(metadata.format.duration || 0)
      }
    })
  })
}

interface VideoMetadata {
  title: string
  file_path: string
  type: 'movie' | 'series' | 'video'
  series_name?: string
  season?: number
  episode?: number
  year?: number
}

function hasAnyPattern(value: string, patterns: RegExp[]) {
  return patterns.some(pattern => pattern.test(value))
}

function classifyNonSeriesFile(filePath: string, year?: number): 'movie' | 'video' {
  const fileName = path.basename(filePath, path.extname(filePath))
  const folderParts = path.dirname(filePath).split(path.sep).slice(-4)
  const context = [fileName, ...folderParts].join(' ').toLowerCase()

  const releasePatterns = [
    /\b(480p|720p|1080p|1440p|2160p|4k|uhd)\b/i,
    /\b(web[- .]?dl|webrip|bluray|b[dr]rip|hdrip|dvdrip|remux|hdtv)\b/i,
    /\b(x264|x265|h\.?264|h\.?265|hevc|av1|aac|dts|ddp?5\.1|10bit)\b/i,
    /\b(dual audio|multi audio|esub|proper|repack|extended|uncut|remastered)\b/i
  ]
  const movieFolderPatterns = [
    /\b(movie|movies|film|films|cinema|hollywood|bollywood|tollywood|kollywood)\b/i
  ]
  const videoFolderPatterns = [
    /\b(video|videos|clips|recordings?|captures?|screen ?recordings?|camera|dcim|lecture|lectures|course|courses|tutorials?|classes|meet|zoom)\b/i
  ]
  const personalVideoPatterns = [
    /^(vid|img|dsc|mov|mvi|wa|whatsapp)[-_ ]?\d{4,}/i,
    /\b(screen ?recording|recording|capture|obs|gameplay|meeting|zoom|google meet|lecture|tutorial|class|course|lesson|webinar|vlog|sample|clip)\b/i,
    /\b(youtube|y2mate|screenrec|bandicam|camtasia)\b/i,
    /\d{4}[-_]\d{2}[-_]\d{2}|\d{8}[-_]\d{6}/
  ]

  const hasReleaseSignal = hasAnyPattern(context, releasePatterns)
  const hasMovieFolder = hasAnyPattern(context, movieFolderPatterns)
  const hasVideoFolder = hasAnyPattern(context, videoFolderPatterns)
  const hasPersonalSignal = hasAnyPattern(context, personalVideoPatterns)
  const hasYear = typeof year === 'number'
  if (hasPersonalSignal || (hasVideoFolder && !hasReleaseSignal && !hasMovieFolder)) return 'video'
  if (hasYear || hasReleaseSignal || hasMovieFolder) return 'movie'

  return 'video'
}

const IGNORED_SCAN_FOLDERS = new Set([
  'windows',
  'system32',
  'syswow64',
  'program files',
  'program files (x86)',
  'programdata',
  '$recycle.bin',
  'system volume information',
  'recovery',
  'appdata',
  '$windows.~bt',
  '$windows.~ws',
  'node_modules',
  '.git',
  '.cache'
])

export function isRootOrSystemDirectory(targetPath: string): boolean {
  if (!targetPath || typeof targetPath !== 'string') return true
  const resolved = path.resolve(targetPath)
  const parsed = path.parse(resolved)

  // Check if target is a drive root (e.g. "C:\", "D:\", "/", "\" )
  if (resolved === parsed.root || /^[a-zA-Z]:[\\/]?$/.test(targetPath.trim())) {
    return true
  }

  // Check for critical system directories
  const baseName = parsed.base.toLowerCase()
  if (IGNORED_SCAN_FOLDERS.has(baseName)) {
    return true
  }

  // Prevent scanning anything inside Windows OS directory
  const winDir = process.env.WINDIR || process.env.SYSTEMROOT || 'C:\\Windows'
  if (winDir && resolved.toLowerCase().startsWith(path.resolve(winDir).toLowerCase())) {
    return true
  }

  return false
}

function findLocalPoster(videoPath: string): string | null {
  const dir = path.dirname(videoPath)
  const posterNames = ['poster.jpg', 'poster.png', 'folder.jpg', 'cover.jpg', 'cover.png']
  
  for (const name of posterNames) {
    const fullPath = path.join(dir, name)
    if (fs.existsSync(fullPath)) return fullPath
  }
  
  // Also check for image with same name as video
  const baseName = path.basename(videoPath, path.extname(videoPath))
  const sameNameJpg = path.join(dir, `${baseName}.jpg`)
  const sameNamePng = path.join(dir, `${baseName}.png`)
  if (fs.existsSync(sameNameJpg)) return sameNameJpg
  if (fs.existsSync(sameNamePng)) return sameNamePng
  
  return null
}

function getCachedPosterTmdbId(posterPath?: string | null): number | null | undefined {
  if (!posterPath) return undefined

  const parsed = path.parse(posterPath)
  const sidecarPath = path.join(parsed.dir, `${parsed.name}.json`)
  if (!fs.existsSync(sidecarPath)) return undefined

  try {
    const sidecar = JSON.parse(fs.readFileSync(sidecarPath, 'utf8'))
    return typeof sidecar.tmdb_id === 'number' ? sidecar.tmdb_id : null
  } catch {
    return undefined
  }
}

function hasPosterIdMismatch(posterPath: string | null, tmdbId: number) {
  const cachedId = getCachedPosterTmdbId(posterPath)
  return cachedId !== undefined && cachedId !== tmdbId
}

export async function extractOfflineThumbnail(videoPath: string, videoId: number, duration: number = 0, timestamp?: number): Promise<string | null> {
  const posterDir = path.join(app.getPath('userData'), 'posters')
  if (!fs.existsSync(posterDir)) {
    fs.mkdirSync(posterDir, { recursive: true })
  }
  return new Promise((resolve) => {
    const ext = '.jpg'
    const fileName = typeof timestamp === 'number'
      ? `${videoId}-snap-${Math.round(timestamp)}${ext}`
      : `${videoId}-snap${ext}`
    const localPath = path.join(posterDir, fileName)
    
    if (typeof timestamp !== 'number' && fs.existsSync(localPath)) {
      const stats = fs.statSync(localPath)
      if (stats.size > 0) {
        console.log(`[FFMPEG] Cache Hit: Snapshot for ${videoId} already exists on disk.`)
        resolve(localPath)
        return
      } else {
        console.warn(`[FFMPEG] Found corrupted 0-byte ghost thumb at ${localPath}. Purging and regenerating...`)
        try { fs.unlinkSync(localPath) } catch (e) {}
      }
    }

    let stamp = 1
    if (typeof timestamp === 'number' && timestamp >= 0) {
      stamp = timestamp
    } else if (duration > 10) {
      stamp = Math.min(10, Math.max(2, duration * 0.1))
    } else if (duration > 0 && duration < 2) {
      stamp = 0.1
    }

    ffmpeg(videoPath)
      .screenshots({
        timestamps: [stamp],
        filename: fileName,
        folder: posterDir
      })
      .on('end', () => {
        if (fs.existsSync(localPath)) {
          const stats = fs.statSync(localPath)
          if (stats.size > 0) {
            console.log(`[FFMPEG] Extracted frame to ${localPath}`)
            return resolve(localPath)
          } else {
            fs.unlinkSync(localPath) // cleanup corrupted 0 byte file
          }
        }
        console.error(`[FFMPEG] Failed: file not generated correctly at ${localPath}`)
        resolve(null)
      })
      .on('error', (err) => {
        console.error('[FFMPEG] Thumbnail extraction failed:', err.message)
        resolve(null)
      })
  })
}

interface ScanFile {
  filePath: string
  metadata: VideoMetadata
  videoId: number
  size: number
  mtime: number
  downloadTmdbId: number | null
  downloadTmdbChanged: boolean
}

const pendingEnrichment = new Map<number, ScanFile>()
const activeEnrichment = new Map<number, ScanFile>()
const SCAN_BATCH_SIZE = 24
const ENRICHMENT_WORKERS = 2
let enrichmentWorkers = 0
let nextTmdbRequest = 0

function readDownloadRoots() {
  const roots = [path.join(app.getPath('downloads'), 'MyCinema')]
  try {
    const raw = fs.readFileSync(path.join(app.getPath('userData'), 'app-settings.json'), 'utf8')
    const configured = JSON.parse(raw).downloadPath
    if (typeof configured === 'string' && configured.trim()) roots.unshift(path.resolve(configured.trim()))
  } catch {}
  return roots
}

function createDownloadLookup() {
  const roots = readDownloadRoots()
  const ids = new Map<string, number | null>()
  return (filePath: string) => {
    for (const root of roots) {
      const name = relativeInside(root, filePath)?.split(path.sep)[0]
      if (!name) continue
      if (!ids.has(name)) {
        const download = getDownloadById(name) || getDownloadByTorrentName(name)
        ids.set(name, download?.tmdb_id || null)
      }
      const id = ids.get(name)
      if (id) return id
    }
    return null
  }
}

function recordVideo(filePath: string, stat: fs.Stats, downloadTmdbId: number | null, retryMetadata: boolean) {
  const previous = getVideoByFilePath(filePath)
  const mtime = Math.round(stat.mtimeMs)
  const changed = !previous || previous.file_size !== stat.size || previous.file_mtime !== mtime
  const downloadTmdbChanged = Boolean(downloadTmdbId && previous?.tmdb_id !== downloadTmdbId)
  if (!changed && !downloadTmdbChanged) {
    if (!retryMetadata && previous.duration > 0) return
    const poster = previous.poster_path
    if (previous.duration > 0 && poster && poster !== 'N/A' &&
        (previous.type === 'video' || ((previous.tagline || previous.genres) && !poster.endsWith('-snap.jpg'))) &&
        (!downloadTmdbId || !hasPosterIdMismatch(poster, downloadTmdbId))) return
  }

  const metadata = parseFilename(filePath)
  if (metadata.type === 'movie') metadata.type = classifyNonSeriesFile(filePath, metadata.year)
  if (metadata.type === 'video' && downloadTmdbId) metadata.type = 'movie'

  let videoId = previous?.id
  if (changed || downloadTmdbChanged) {
    videoId = addVideo({
      ...metadata,
      file_path: previous?.file_path ?? filePath,
      title: previous?.type === metadata.type ? previous.title : metadata.title,
      duration: changed && previous?.file_mtime > 0 ? 0 : previous?.duration,
      tmdb_id: downloadTmdbId,
      file_size: stat.size,
      file_mtime: mtime
    }).id
    scheduleLibraryUpdate()
  }

  if (!videoId || !stat.size) return

  const queued = pendingEnrichment.get(videoId) ?? activeEnrichment.get(videoId)
  if (queued?.size === stat.size && queued.mtime === mtime && queued.downloadTmdbId === downloadTmdbId) return
  pendingEnrichment.set(videoId, { filePath, metadata, videoId, size: stat.size, mtime, downloadTmdbId, downloadTmdbChanged })
  if (enrichmentWorkers < ENRICHMENT_WORKERS) {
    enrichmentWorkers++
    setImmediate(() => void runEnrichment())
  }
}

async function runEnrichment() {
  try {
    for (const [videoId, file] of pendingEnrichment) {
      if (activeEnrichment.has(videoId)) continue
      pendingEnrichment.delete(videoId)
      activeEnrichment.set(videoId, file)
      try {
        await enrichVideo(file)
      } catch (error) {
        console.warn(`[Scanner] Could not enrich ${file.filePath}:`, error)
      } finally {
        activeEnrichment.delete(videoId)
      }
      // Let filesystem events and renderer requests through during large batches.
      await new Promise<void>(resolve => setImmediate(resolve))
    }
  } finally {
    enrichmentWorkers--
  }
}

async function enrichVideo(file: ScanFile) {
  const { filePath, metadata, videoId, downloadTmdbId, downloadTmdbChanged } = file
  const current = () => {
    const video = getVideoById(videoId)
    return video?.file_mtime === file.mtime && video.file_size === file.size &&
      (!downloadTmdbId || video.tmdb_id === downloadTmdbId) ? video : null
  }
  const original = current()
  if (!original) return

  let duration = original.duration
  if (!(duration > 0)) {
    duration = await getVideoDuration(filePath)
    if (!current()) return
    if (duration > 0) {
      updateScannedVideoDuration(videoId, duration)
      scheduleLibraryUpdate()
    }
  }

  const localPoster = findLocalPoster(filePath)
  const isSnap = original.poster_path?.endsWith('-snap.jpg')
  const hasPoster = original.poster_path && original.poster_path !== 'N/A'
  const missingPoster = !localPoster && (!hasPoster || isSnap)
  const wrongPoster = downloadTmdbId && hasPosterIdMismatch(original.poster_path, downloadTmdbId)
  const save = (details: any) => {
    if (!current()) return
    updateVideoMetadata(videoId, details)
    scheduleLibraryUpdate()
  }

  if (metadata.type === 'video') {
    const poster = localPoster || (duration > 0 ? await extractOfflineThumbnail(filePath, videoId, duration) : null)
    if ((poster && poster !== original.poster_path) || original.overview || original.tmdb_id || original.genres || original.tagline) {
      save({ poster_path: poster || original.poster_path, overview: null, tmdb_id: null })
    }
    return
  }

  if (localPoster && (!hasPoster || isSnap)) save({ ...original, poster_path: localPoster })
  if (!missingPoster && (original.tagline || original.genres) && !downloadTmdbChanged && !wrongPoster) return

  if (metadata.series_name) {
    const cached = getSeriesArtwork(metadata.series_name, downloadTmdbId)
    if (cached) {
      save(cached)
      return
    }
  }

  const title = metadata.series_name || metadata.title
  const isGuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(title)
    || /^[0-9a-f]{32,40}$/i.test(title.replace(/\s/g, ''))
  const spaces = (title.match(/ /g) || []).length
  const isJunk = isGuid || (spaces > 6 && (!metadata.series_name || title.length > 80))
  if (!isJunk) {
    const requestAt = Math.max(Date.now(), nextTmdbRequest)
    nextTmdbRequest = requestAt + 500
    if (requestAt > Date.now()) {
      await new Promise(resolve => setTimeout(resolve, requestAt - Date.now()))
    }
    if (!current()) return
    const details = await fetchTmdbMetadata(videoId, title, metadata.type, metadata.year, original.tmdb_id)
    if (details?.poster_path) {
      save(details)
      return
    }
  }

  if (!current() || localPoster || duration <= 0) return
  const poster = await extractOfflineThumbnail(filePath, videoId, duration)
  if (poster && poster !== original.poster_path) save({ ...original, poster_path: poster })
}

async function readScanPath(filePath: string) {
  try {
    return await fs.promises.lstat(filePath)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') return null
    console.warn(`[Scanner] Could not read ${filePath}:`, error)
    return undefined
  }
}

const folderScans = new Map<string, Set<AbortController>>()

export function cancelFolderScan(folderPath: string) {
  for (const scan of folderScans.get(normalizeVideoPath(folderPath)) ?? []) scan.abort()
}

export async function scanFolder(rootPath: string, watcherSignal?: AbortSignal) {
  const root = path.resolve(rootPath)
  const key = normalizeVideoPath(root)
  const scan = new AbortController()
  const scans = folderScans.get(key) ?? new Set<AbortController>()
  scans.add(scan)
  folderScans.set(key, scans)
  const stopped = () => scan.signal.aborted || watcherSignal?.aborted
  try {
    const resolveDownload = createDownloadLookup()
    const seen = new Set<string>()
    const pending = [root]
    let rootRead = false
    while (pending.length && !stopped()) {
      const dirs = pending.splice(-SCAN_BATCH_SIZE)
      const listings = await Promise.all(dirs.map(async dir => {
        try {
          return await fs.promises.readdir(dir, { withFileTypes: true })
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            console.warn(`[Scanner] Could not list ${dir}:`, error)
          }
          return null
        }
      }))
      if (stopped()) return
      const files: string[] = []
      for (const [i, entries] of listings.entries()) {
        if (!entries) continue
        if (dirs[i] === root) rootRead = true
        for (const entry of entries) {
          if (entry.isSymbolicLink() || IGNORED_SCAN_FOLDERS.has(entry.name.toLowerCase())) continue
          const filePath = path.join(dirs[i], entry.name)
          if (entry.isDirectory()) pending.push(filePath)
          else if (entry.isFile() && isVideoFilePath(entry.name)) files.push(filePath)
        }
      }
      for (let i = 0; i < files.length && !stopped(); i += SCAN_BATCH_SIZE) {
        await Promise.all(files.slice(i, i + SCAN_BATCH_SIZE).map(async filePath => {
          const stat = await readScanPath(filePath)
          if (!stopped() && stat?.isFile()) {
            seen.add(normalizeVideoPath(filePath))
            recordVideo(filePath, stat, resolveDownload(filePath), true)
          }
        }))
      }
    }

    if (!rootRead || stopped()) return
    const missing = getIndexedVideoPaths().filter(video =>
      relativeInside(root, video.file_path) !== null && !seen.has(normalizeVideoPath(video.file_path)))
    for (let i = 0; i < missing.length && !stopped(); i += SCAN_BATCH_SIZE) {
      await Promise.all(missing.slice(i, i + SCAN_BATCH_SIZE).map(async video => {
        if (await readScanPath(video.file_path) === null && !stopped()) {
          deleteVideo(video.id)
          scheduleLibraryUpdate()
        }
      }))
    }
  } finally {
    scans.delete(scan)
    if (!scans.size) folderScans.delete(key)
  }
}

async function scanFolderChanges(rootPath: string, changes: Iterable<string>, signal: AbortSignal) {
  const root = path.resolve(rootPath)
  const realRoot = await fs.promises.realpath(root).catch(() => null)
  if (!realRoot || signal.aborted) return

  const resolveDownload = createDownloadLookup()
  const paths = [...changes]
  for (let i = 0; i < paths.length && !signal.aborted; i += SCAN_BATCH_SIZE) {
    await Promise.all(paths.slice(i, i + SCAN_BATCH_SIZE).map(async name => {
      const filePath = path.resolve(root, name)
      const relative = relativeInside(root, filePath)
      if (!relative || relative.split(path.sep).some(part => IGNORED_SCAN_FOLDERS.has(part.toLowerCase()))) return

      const stat = await readScanPath(filePath)
      if (signal.aborted) return
      if (stat === null) {
        if (removeVideosUnderPath(filePath)) scheduleLibraryUpdate()
        return
      }
      if (!stat || !(stat.isDirectory() || (stat.isFile() && isVideoFilePath(filePath)))) return
      const realPath = await fs.promises.realpath(filePath).catch(() => null)
      if (signal.aborted || !realPath ||
          normalizeVideoPath(realPath) !== normalizeVideoPath(path.join(realRoot, relative))) return

      if (stat.isDirectory()) await scanFolder(filePath, signal)
      else {
        const latest = await readScanPath(filePath)
        if (!signal.aborted && latest?.isFile()) recordVideo(filePath, latest, resolveDownload(filePath), false)
      }
    }))
  }
}

export function watchLibraryFolder(folderPath: string, onError: () => void) {
  if (isRootOrSystemDirectory(folderPath) || !fs.existsSync(folderPath)) return

  const lifecycle = new AbortController()
  const pending = new Set<string>()
  const writing = new Map<string, ReturnType<typeof setTimeout>>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let reconcile = false

  const schedule = () => {
    if (timer) return
    timer = setTimeout(() => {
      timer = undefined
      const changes = [...pending]
      pending.clear()
      const rescan = reconcile
      reconcile = false
      if (changes.length) {
        void scanFolderChanges(folderPath, changes, lifecycle.signal).catch(error =>
          console.warn('[Watcher] Could not index changed paths:', error))
      }
      if (rescan) {
        void scanFolder(folderPath, lifecycle.signal).catch(error =>
          console.warn('[Watcher] Could not reconcile folder:', error))
      }
    }, 40)
  }

  try {
    const watcher = fs.watch(folderPath, { recursive: true }, (event, filename) => {
      if (lifecycle.signal.aborted) return
      if (!filename) {
        reconcile = true
        schedule()
        return
      }
      if (event === 'rename') {
        clearTimeout(writing.get(filename))
        writing.delete(filename)
        pending.add(filename)
        schedule()
      } else if (isVideoFilePath(filename)) {
        const previousWrite = writing.get(filename)
        if (previousWrite) clearTimeout(previousWrite)
        else {
          pending.add(filename)
          schedule()
        }
        // A copy can emit many writes. Recheck its metadata after writes settle.
        writing.set(filename, setTimeout(() => {
          writing.delete(filename)
          pending.add(filename)
          schedule()
        }, 300))
      }
    })
    const close = () => {
      lifecycle.abort()
      clearTimeout(timer)
      for (const timeout of writing.values()) clearTimeout(timeout)
      watcher.close()
    }
    watcher.on('error', (err) => {
      console.warn(`[Watcher] Error watching "${folderPath}": ${err.message}`)
      close()
      onError()
    })
    return { close }
  } catch (err) {
    console.warn(`[Watcher] Could not watch "${folderPath}": ${(err as Error).message}`)
  }
}

export async function getEmbeddedSubtitles(filePath: string): Promise<any[]> {
  return new Promise((resolve) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err || !metadata || !metadata.streams) {
        console.error('Error probing file for subtitles:', err)
        resolve([])
        return
      }
      const subs = metadata.streams.filter(s => 
        s.codec_type === 'subtitle' && 
        s.codec_name !== 'hdmv_pgs_subtitle' && 
        s.codec_name !== 'dvd_subtitle' &&
        s.codec_name !== 'dvbsub'
      )
      const formatted = subs.map(s => ({
        index: s.index,
        language: s.tags?.language || 'Unknown',
        title: s.tags?.title || ''
      }))
      resolve(formatted)
    })
  })
}

export async function getEmbeddedAudio(filePath: string): Promise<any[]> {
  return new Promise((resolve) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err || !metadata || !metadata.streams) {
        console.error('Error probing file for audio:', err)
        resolve([])
        return
      }
      const audios = metadata.streams.filter(s => s.codec_type === 'audio')
      const formatted = audios.map(s => ({
        index: s.index,
        language: s.tags?.language || 'Unknown',
        title: s.tags?.title || '',
        codec: s.codec_name || 'unknown',
        channels: s.channels || 2
      }))
      resolve(formatted)
    })
  })
}

function parseFilename(filePath: string): VideoMetadata {
  const fileName = path.basename(filePath, path.extname(filePath))
  const parentDir = path.basename(path.dirname(filePath))
  const grandParentDir = path.basename(path.dirname(path.dirname(filePath)))

  // 1. Extract Year but don't truncate the whole filename yet
  let year: number | undefined
  const yearMatch = fileName.match(/[._\s(](19|20)\d{2}([._\s)]|$)/)
  if (yearMatch) {
    year = parseInt(yearMatch[0].replace(/[^0-9]/g, ''), 10)
  }

  // 2. Robust Series patterns (applied to the FULL filename)
  const seriesPatterns = [
    /(.+?)[. ]s(\d+)e(\d+)(.*)/i,
    /(.+?)[. ](\d+)x(\d+)(.*)/i,
    /(.+?)[. ]season[. ](\d+)[. ]episode[. ](\d+)(.*)/i,
    /(.+?)[. ]s(\d+)[. ]e(\d+)(.*)/i,
    /(.+?)[. ]episode[. ](\d+)(.*)/i,
    /(.+?)[. ]ep[. ]?(\d+)(.*)/i
  ]

  for (let i = 0; i < seriesPatterns.length; i++) {
    const pattern = seriesPatterns[i]
    const match = fileName.match(pattern)
    
    if (match) {
      const isAggressivePattern = i === seriesPatterns.length - 1
      if (isAggressivePattern && year && !fileName.toLowerCase().includes('episode') && !fileName.toLowerCase().includes('ep')) {
         // If it's just a number at the end and we have a year, it's likely a movie sequel
         continue;
      }

      let seriesName = match[1].trim()
      
      // Clean seriesName of "Season X" suffixes
      seriesName = seriesName.replace(/[._\s]season[._\s]\d+$/i, '').trim()
      seriesName = seriesName.replace(/[._\s]s\d+$/i, '').trim()

      // Clean seriesName of year and noise
      const seriesYearMatch = seriesName.match(/[._\s(](19|20)\d{2}([._\s)]|$)/)
      if (seriesYearMatch) {
        seriesName = seriesName.substring(0, seriesYearMatch.index).trim()
      }

      const noise = [
        /\b\d{3,4}p\b/gi, /\bWEBRip\b/gi, /\bBluRay\b/gi, /\bx264\b/gi, /\bx265\b/gi, /\bh264\b/gi, /\bh265\b/gi,
        /\bHDR\b/gi, /\bDVDRip\b/gi, /\bBDRip\b/gi, /\bHDRip\b/gi, /\bAAC\b/gi, /\bDTS\b/gi, /\bDD5\.1\b/gi, /\b10bit\b/gi, /\bWEB-DL\b/gi,
        /\[.*?\]/g, /\(.*?\)/g, /[._-]/g
      ]
      noise.forEach(p => { seriesName = seriesName.replace(p, ' ') })
      seriesName = seriesName.replace(/\s+/g, ' ').trim()

      const isShortMatch = i >= 4
      const season = isShortMatch ? 1 : parseInt(match[2], 10)
      const episode = isShortMatch ? parseInt(match[2], 10) : parseInt(match[3], 10)
      const rawExtra = (isShortMatch ? match[3] : match[4]) || ''
      
      if (isShortMatch && (episode > 1900 && episode < 2100)) continue;

      let cleanedExtra = rawExtra.replace(/^[. -]+/, '').trim()
      const extraNoise = [
        /\b\d{3,4}p\b/gi, /\bWEBRip\b/gi, /\bBluRay\b/gi, /\bx264\b/gi, /\bx265\b/gi, /\bh264\b/gi, /\bh265\b/gi,
        /\bHDR\b/gi, /\bDVDRip\b/gi, /\bBDRip\b/gi, /\bHDRip\b/gi, /\bAAC\b/gi, /\bDTS\b/gi, /\bDD5\.1\b/gi, /\b10bit\b/gi, /\bWEB-DL\b/gi,
        /\bHDTV\b/gi, /\bProper\b/gi, /\bRepack\b/gi, /\bDual Audio\b/gi, /\bMulti Audio\b/gi, /\bHindi\b/gi, /\bEnglish\b/gi, /\bESub\b/gi,
        /\[.*?\]/g, /\(.*?\)/g, /[._-]/g
      ]
      extraNoise.forEach(p => { cleanedExtra = cleanedExtra.replace(p, ' ') })
      cleanedExtra = cleanedExtra.replace(/\s+/g, ' ').trim()

      if (isAggressivePattern && episode < 10 && !cleanedExtra) continue;

      const sTag = `S${season.toString().padStart(2, '0')}E${episode.toString().padStart(2, '0')}`
      const episodeTitle = cleanedExtra ? `${sTag} - ${cleanedExtra}` : sTag

      return {
        title: `${seriesName} - ${episodeTitle}`,
        type: 'series',
        series_name: seriesName,
        season,
        episode,
        file_path: filePath
      }
    }
  }

  // 3. Check folder structure (Season/Series)
  const seasonMatch = parentDir.match(/season[. ](\d+)/i) || parentDir.match(/s(\d+)/i)
  if (seasonMatch) {
    const season = parseInt(seasonMatch[1])
    const episodeMatch = fileName.match(/episode[. ](\d+)/i) || fileName.match(/e(\d+)/i) || fileName.match(/^(\d+)/)
    
    if (episodeMatch) {
      const episode = parseInt(episodeMatch[1])
      const seriesName = grandParentDir.replace(/[._]/g, ' ').trim()
      
      return {
        title: `${seriesName} - S${season.toString().padStart(2, '0')}E${episode.toString().padStart(2, '0')}`,
        type: 'series',
        series_name: seriesName,
        season,
        episode,
        file_path: filePath
      }
    }
  }

  // 4. Movie (fallback) - Now we do the heavy cleaning for movie title
  let cleanName = fileName
  if (yearMatch) {
    cleanName = fileName.substring(0, yearMatch.index).trim()
  }

  const movieNoise = [
    /\b\d{3,4}p\b/gi, /\bWEBRip\b/gi, /\bBluRay\b/gi, /\bx264\b/gi, /\bx265\b/gi, /\bh264\b/gi, /\bh265\b/gi,
    /\bHDR\b/gi, /\bDVDRip\b/gi, /\bBDRip\b/gi, /\bHDRip\b/gi, /\bAAC\b/gi, /\bDTS\b/gi, /\bDD5\.1\b/gi, /\b10bit\b/gi, /\bWEB-DL\b/gi,
    /\bDirectors?\.Cut\b/gi, /\bRemastered\b/gi, /\bExtended\b/gi, /\bUncut\b/gi, /\bRepack\b/gi, /\bProper\b/gi,
    /\[.*?\]/g, /\(.*?\)/g, /www\..*?\.[a-z]{2,3}/gi, /\bHDHub4u\b/gi, /\bKatMovieHD\b/gi, /\bMovies4u\b/gi, /\bHindi\b/gi, /\bEnglish\b/gi, /\bDual Audio\b/gi, /\bESub\b/gi, /\bHD\b/gi
  ]
  movieNoise.forEach(pattern => { cleanName = cleanName.replace(pattern, '') })
  cleanName = cleanName.replace(/[._-]/g, ' ').replace(/\s+/g, ' ').trim()

  if (cleanName.toLowerCase().endsWith(' the movie')) {
    cleanName = cleanName.substring(0, cleanName.length - 10).trim()
  }
  if (cleanName.length > 100) cleanName = cleanName.substring(0, 100).trim()

  return {
    title: cleanName,
    type: 'movie',
    file_path: filePath,
    year
  }
}
