import type { Video } from '../types'

const NATIVE_VIDEO_CODEC = /(?:^|[^a-z0-9])(?:hevc|[hx][ ._-]?265|hvc1|hev1|vvc|[hx][ ._-]?266)(?=$|[^a-z0-9])/i
const NATIVE_CONTAINER = /\.(?:mkv|avi|ts|m2ts|mts|wmv|flv|mpeg|mpg|vob|rmvb)$/i
const LOCAL_MEDIA_PATH = /^(?:[a-z]:[\\/]|\\\\|\/)/i
const BROWSER_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1', 'theora'])

export async function needsNativeMoviePlayer(video: Video): Promise<boolean> {
  const source = video.file_path || video.streamUrl || ''
  const mediaPath = source.split(/[?#]/, 1)[0]
  if (video.streamSourceId || NATIVE_CONTAINER.test(mediaPath) || NATIVE_VIDEO_CODEC.test(mediaPath.split(/[\\/]/).pop() || '')) {
    return true
  }

  // Extensions such as MP4 and MOV do not identify the video codec.
  if (!LOCAL_MEDIA_PATH.test(source)) return true
  if (!window.api.getMediaInfo) return true
  let timeout: number | undefined
  try {
    const info = await Promise.race([
      window.api.getMediaInfo(source),
      new Promise<null>(resolve => { timeout = window.setTimeout(() => resolve(null), 1200) })
    ])
    const codec = info?.video?.codec
    return typeof codec !== 'string' || !BROWSER_CODECS.has(codec.toLowerCase())
  } catch {
    return true
  } finally {
    window.clearTimeout(timeout)
  }
}
