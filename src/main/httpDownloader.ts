import fs from 'fs'
import path from 'path'
import { pipeline } from 'node:stream/promises'
import { setTimeout as delay } from 'node:timers/promises'
import https from 'https'
import http from 'http'
import { app, shell } from 'electron'
import * as db from './db'
import { ArchiveFormat, detectArchiveType } from '../shared/downloadTitleParser'
import { parseContentDispositionFilename } from './downloadMetadata'

export interface HttpDownloadItem {
  id: string
  url: string
  fileName: string
  title: string
  savePath: string
  partPath: string
  totalBytes: number
  downloadedBytes: number
  status: 'downloading' | 'connecting' | 'paused' | 'done' | 'error' | 'queued'
  speed: number
  timeRemaining: number
  lastBytes: number
  lastTime: number
  abortController?: AbortController
  task?: Promise<void>
  finalizing?: boolean
  errorMessage?: string
  tmdbId?: number
  archiveType?: ArchiveFormat | null
}

// Active in-flight HTTP downloads keyed by ID
const activeHttpDownloads = new Map<string, HttpDownloadItem>()

// Progress callback registered by index.ts
type ProgressBroadcaster = (id: string, torrentLike: any, status: string, errorMessage?: string) => void
let progressBroadcaster: ProgressBroadcaster | null = null

type HttpCompleteCallback = (item: HttpDownloadItem) => void
let httpCompleteCallback: HttpCompleteCallback | null = null

export function registerHttpProgressBroadcaster(fn: ProgressBroadcaster): void {
  progressBroadcaster = fn
}

export function registerHttpCompleteCallback(fn: HttpCompleteCallback): void {
  httpCompleteCallback = fn
}

export function isHttpDownload(id: string): boolean {
  return activeHttpDownloads.has(id) || Boolean(
    db.getDownloads().find((d: any) => d.id === id && (d.magnet?.startsWith('http://') || d.magnet?.startsWith('https://')))
  )
}

export function getActiveHttpDownload(id: string): HttpDownloadItem | undefined {
  return activeHttpDownloads.get(id)
}

export function getActiveHttpDownloadCount(): number {
  return [...activeHttpDownloads.values()].filter(
    (i) => i.status === 'downloading' || i.status === 'connecting'
  ).length
}

let downloadDirResolver: (() => string) | null = null

export function registerDownloadDirResolver(fn: () => string): void {
  downloadDirResolver = fn
}

export function getDownloadRoot(): string {
  if (downloadDirResolver) {
    try {
      const resolved = downloadDirResolver()
      if (resolved && typeof resolved === 'string') return resolved
    } catch (err) {
      console.warn('[HttpDownloader] Resolver failed, falling back to default:', err)
    }
  }
  return path.join(app.getPath('downloads'), 'MyCinema')
}

export function getDownloadDestination(fileName: string, explicitRoot?: string): { savePath: string; partPath: string } {
  const root = explicitRoot || getDownloadRoot()
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true })
  }
  let cleanName = fileName.replace(/[<>:"/\\|?*]+/g, '_')
  cleanName = cleanName.replace(/\.(part|crdownload|fdmdownload|!ut|bc!)$/i, '')
  const savePath = path.join(root, cleanName)
  const partPath = path.join(root, `${cleanName}.part`)
  return { savePath, partPath }
}

async function receiveDownload(item: HttpDownloadItem, signal: AbortSignal, restart = false): Promise<void> {
  let url = new URL(item.url)
  const validatorPath = item.partPath + '.validator'
  item.downloadedBytes = (await fs.promises.stat(item.partPath).catch(() => null))?.size ?? 0
  const validator = item.downloadedBytes > 0
    ? await fs.promises.readFile(validatorPath, 'utf8').catch(() => '')
    : ''
  const offset = item.downloadedBytes
  const headers: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0',
    'Accept-Encoding': 'identity'
  }
  if (offset > 0 && !restart) {
    headers.Range = `bytes=${offset}-`
    if (validator) headers['If-Range'] = validator
  }

  for (let redirects = 0; redirects <= 8; redirects++) {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Unsupported download protocol')
    const client = url.protocol === 'https:' ? https : http
    const response = await new Promise<http.IncomingMessage>((resolve, reject) => {
      const request = client.get(url, { headers, signal }, resolve)
      request.on('error', reject)
      request.setTimeout(30000, () => request.destroy(Object.assign(new Error('Download timed out'), { code: 'ETIMEDOUT' })))
    })
    const status = response.statusCode
    if (status && [301, 302, 303, 307, 308].includes(status) && response.headers.location) {
      response.destroy()
      url = new URL(response.headers.location, url)
      continue
    }

    const receivedValidator = typeof response.headers.etag === 'string' && !response.headers.etag.startsWith('W/')
      ? response.headers.etag : response.headers['last-modified']
    if (status === 416) {
      response.destroy()
      const range = /^bytes \*\/(\d+)$/.exec(response.headers['content-range'] || '')
      if (offset > 0 && range && Number(range[1]) === offset && validator && validator === receivedValidator) {
        item.totalBytes = offset
        return
      }
      if (offset > 0 && !restart) return receiveDownload(item, signal, true)
      throw new Error('The server rejected resume. The existing partial file was preserved.')
    }
    if (status !== 200 && status !== 206) {
      response.destroy()
      throw new Error(`HTTP server returned status ${status}`)
    }
    const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers['content-range'] || '')
    const length = response.headers['content-length'] === undefined ? null : Number(response.headers['content-length'])
    if (status === 206 && (restart || !range || Number(range[1]) !== offset || Number(range[2]) < offset ||
      Number(range[2]) + 1 !== Number(range[3]) ||
      (length !== null && length !== Number(range[3]) - offset) ||
      (validator && receivedValidator && validator !== receivedValidator))) {
      response.destroy()
      throw new Error('The server returned an invalid range. The existing partial file was preserved.')
    }

    const name = parseContentDispositionFilename(response.headers['content-disposition'])
    item.archiveType ??= detectArchiveType(name || item.fileName, response.headers['content-type']) ?? null
    const append = status === 206 && offset > 0
    // Preserve a partial from a previous response until the full replacement succeeds.
    const writingPath = append || offset === 0 ? item.partPath : item.partPath + '.restart'
    item.totalBytes = range && status === 206 ? Number(range[3]) : (length ?? 0)
    item.downloadedBytes = append ? offset : 0
    item.lastBytes = item.downloadedBytes
    item.lastTime = Date.now()
    if (writingPath === item.partPath && receivedValidator && (!append || validator)) {
      await fs.promises.writeFile(validatorPath, receivedValidator)
    }
    const timer = setInterval(() => calculateSpeedAndEta(item), 1000)
    try {
      response.on('data', (chunk: Buffer) => { item.downloadedBytes += chunk.length })
      await pipeline(response, fs.createWriteStream(writingPath, { flags: append ? 'a' : 'w' }), { signal })
      if (item.totalBytes && item.downloadedBytes !== item.totalBytes) throw new Error('Incomplete download')
      if (writingPath !== item.partPath) {
        await fs.promises.rename(writingPath, item.partPath)
        await fs.promises.rm(validatorPath, { force: true })
      }
      return
    } finally {
      clearInterval(timer)
      response.destroy()
      if (writingPath !== item.partPath) await fs.promises.rm(writingPath, { force: true }).catch(() => {})
    }
  }
  throw new Error('Too many HTTP redirects')
}

async function runDownload(item: HttpDownloadItem): Promise<void> {
  const controller = new AbortController()
  item.abortController = controller
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        await receiveDownload(item, controller.signal)
        break
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code
        if (attempt >= 3 || controller.signal.aborted || !['ECONNRESET', 'ERR_STREAM_PREMATURE_CLOSE', 'ETIMEDOUT'].includes(code || '')) throw error
        await delay(attempt * 500, undefined, { signal: controller.signal })
      }
    }
    if (controller.signal.aborted) return
    item.finalizing = true
    // A hard link publishes complete bytes atomically and fails if the name exists.
    await fs.promises.link(item.partPath, item.savePath)
    await fs.promises.unlink(item.partPath).catch(console.warn)
    await fs.promises.rm(item.partPath + '.validator', { force: true }).catch(console.warn)
    item.status = 'done'
    item.speed = 0
    item.timeRemaining = 0
    activeHttpDownloads.delete(item.id)
    notifyProgress(item, 'done')
    try { httpCompleteCallback?.(item) } catch (error) { console.warn('[HttpDownloader] Completion callback failed:', error) }
  } catch (error) {
    if (controller.signal.aborted) return
    item.status = 'error'
    item.errorMessage = error instanceof Error ? error.message : String(error)
    notifyProgress(item, 'error', item.errorMessage)
  } finally {
    item.finalizing = false
  }
}

function calculateSpeedAndEta(item: HttpDownloadItem): void {
  const now = Date.now()
  const elapsedSec = (now - item.lastTime) / 1000
  if (elapsedSec <= 0) return

  const bytesDelta = item.downloadedBytes - item.lastBytes
  item.speed = Math.max(0, bytesDelta / elapsedSec)
  item.lastBytes = item.downloadedBytes
  item.lastTime = now

  if (item.totalBytes > 0 && item.speed > 0) {
    const remainingBytes = Math.max(0, item.totalBytes - item.downloadedBytes)
    item.timeRemaining = (remainingBytes / item.speed) * 1000 // ms
  } else {
    item.timeRemaining = 0
  }

  notifyProgress(item, 'downloading')
}

function notifyProgress(item: HttpDownloadItem, status: string, errorMessage?: string): void {
  if (!progressBroadcaster) return
  if (item.downloadedBytes > item.totalBytes && item.totalBytes > 0) {
    item.totalBytes = item.downloadedBytes
  }
  const total = Math.max(item.totalBytes, item.downloadedBytes)
  let progressRatio = 0
  if (status === 'done') {
    progressRatio = 1
  } else if (total > 0) {
    progressRatio = Math.min(0.999, Math.max(0, item.downloadedBytes / total))
  }

  progressBroadcaster(
    item.id,
    {
      progress: progressRatio,
      downloadSpeed: item.status === 'paused' || item.status === 'queued' || item.status === 'done' ? 0 : item.speed,
      timeRemaining: item.status === 'paused' || item.status === 'queued' || item.status === 'done' ? 0 : item.timeRemaining,
      length: total,
      downloaded: item.downloadedBytes,
      name: item.fileName,
      path: item.savePath,
      _myCinemaTitle: item.title,
      _myCinemaName: item.fileName,
      _myCinemaPath: item.savePath,
      _myCinemaArchiveType: item.archiveType ?? detectArchiveType(item.fileName) ?? null
    },
    status,
    errorMessage
  )
}

export function pauseHttpDownload(id: string, newStatus: 'paused' | 'queued' = 'paused'): boolean {
  const item = activeHttpDownloads.get(id)
  if (!item) {
    // Check if recorded in DB
    const row = db.getDownloads().find((d: any) => d.id === id)
    if (row) {
      row.status = newStatus
      row.downloadSpeed = '0 B/s'
      row.timeRemaining = '—'
      db.updateDownload(row)
      return true
    }
    return false
  }

  if (item.finalizing) return false
  item.status = newStatus
  item.speed = 0
  item.timeRemaining = 0
  item.abortController?.abort()

  const row = db.getDownloads().find((d: any) => d.id === id)
  if (row) {
    row.status = newStatus
    row.downloadSpeed = '0 B/s'
    row.timeRemaining = '—'
    try { db.updateDownload(row) } catch {}
  }

  notifyProgress(item, newStatus)
  return true
}

export async function resumeHttpDownload(id: string): Promise<boolean> {
  const row = db.getDownloads().find((d: any) => d.id === id)
  if (!row) return false

  let item = activeHttpDownloads.get(id)
  if (!item) {
    let savePath = row.downloadPath || row.download_path
    let partPath = ''
    if (savePath) {
      if (savePath.toLowerCase().endsWith('.part')) {
        partPath = savePath
        savePath = savePath.slice(0, -5)
      } else {
        partPath = `${savePath}.part`
      }
    } else {
      const dest = getDownloadDestination(row.name || row.title)
      savePath = dest.savePath
      partPath = dest.partPath
    }
    let existingBytes = 0
    if (fs.existsSync(partPath)) {
      try { existingBytes = fs.statSync(partPath).size } catch {}
    }

    item = {
      id,
      url: row.magnet,
      fileName: row.name || row.title,
      title: row.title,
      savePath,
      partPath,
      totalBytes: 0,
      downloadedBytes: existingBytes,
      status: 'downloading',
      speed: 0,
      timeRemaining: 0,
      lastBytes: existingBytes,
      lastTime: Date.now(),
      tmdbId: row.tmdbId ?? row.tmdb_id,
      archiveType: row.archiveType ?? row.archive_type ?? detectArchiveType(row.name || savePath) ?? detectArchiveType(row.magnet) ?? null
    }
    activeHttpDownloads.set(id, item)
  }

  if (item.task && item.status === 'downloading') return true
  if (item.task) await item.task
  if (activeHttpDownloads.get(id) !== item) return false
  if (item.task) return true
  item.status = 'downloading'
  item.lastTime = Date.now()
  item.lastBytes = item.downloadedBytes

  const dlRow = {
    ...row,
    status: 'downloading',
    downloadSpeed: '0 B/s'
  }
  try { db.updateDownload(dlRow) } catch {}

  notifyProgress(item, 'downloading')
  item.task = runDownload(item).finally(() => { item!.task = undefined })

  return true
}

export async function cancelHttpDownload(id: string, deleteFile = false): Promise<boolean> {
  const item = activeHttpDownloads.get(id)
  if (item?.finalizing) return false
  if (item) {
    item.status = 'paused'
    item.abortController?.abort()
    await item.task
    activeHttpDownloads.delete(id)
  }
  const row = db.getDownloads().find((download: any) => download.id === id)
  if (deleteFile && row) {
    const savePath = item?.savePath || row.downloadPath
    if (!savePath) return true
    const partPath = item?.partPath || (savePath.endsWith('.part') ? savePath : savePath + '.part')
    for (const file of [partPath, partPath + '.validator', partPath + '.restart']) {
      if (fs.existsSync(file)) await fs.promises.unlink(file)
    }
    if (row.status === 'done' && fs.existsSync(savePath)) await shell.trashItem(savePath)
  }
  return true
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0 || !Number.isFinite(bytes)) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  const i = Math.min(sizes.length - 1, Math.max(0, Math.floor(Math.log(bytes) / Math.log(k))))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}
