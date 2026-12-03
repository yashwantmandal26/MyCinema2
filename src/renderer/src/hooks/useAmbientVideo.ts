import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

const AMBIENT_RESPONSE_MS = 100
const AMBIENT_FRAME_INTERVAL_MS = 1000 / 30 - 1
const MAX_EDGE_REFLECTION = 0.06

export function useAmbientVideo(videoRef: RefObject<HTMLVideoElement>, enabled: boolean, source: string, captionBand: number) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!enabled || !video || !canvas) return

    const frame = document.createElement('canvas')
    frame.width = canvas.width
    frame.height = canvas.height
    const context = frame.getContext('2d', { alpha: false })
    const output = canvas.getContext('2d', { alpha: false })
    if (!context || !output) return
    context.imageSmoothingQuality = 'high'

    let callback = 0
    let lastFrameAt: number | null = null

    const tiles = (videoSize: number, start: number, size: number, total: number) => {
      const end = total - start - size
      const startDepth = videoSize * Math.min(MAX_EDGE_REFLECTION, start / size)
      const endDepth = videoSize * Math.min(MAX_EDGE_REFLECTION, end / size)
      return [
        { from: 0, length: startDepth, start: 0, size: start, reflected: true },
        { from: 0, length: videoSize, start, size, reflected: false },
        { from: videoSize - endDepth, length: endDepth, start: start + size, size: end, reflected: true }
      ].filter(part => part.size > 0)
    }

    const drawFrame = (now: number, reset = false) => {
      const { videoWidth, videoHeight } = video
      if (video.readyState < 2 || !videoWidth || !videoHeight || !canvas.clientWidth || !canvas.clientHeight) return

      const ratio = (videoWidth / videoHeight) / (canvas.clientWidth / canvas.clientHeight)
      const maxHeight = 1 - captionBand
      const drawWidth = Math.max(1, Math.round(frame.width * Math.min(1, ratio * maxHeight)))
      const drawHeight = Math.max(1, Math.round(frame.height * Math.min(maxHeight, 1 / ratio)))
      const left = Math.floor((frame.width - drawWidth) / 2)
      const top = Math.max(0, Math.min(Math.floor((frame.height - drawHeight) / 2), Math.round(frame.height * maxHeight) - drawHeight))
      const horizontal = tiles(videoWidth, left, drawWidth, frame.width)
      const vertical = tiles(videoHeight, top, drawHeight, frame.height)

      for (const x of horizontal) {
        for (const y of vertical) {
          context.save()
          context.translate(x.start + (x.reflected ? x.size : 0), y.start + (y.reflected ? y.size : 0))
          context.scale(x.reflected ? -1 : 1, y.reflected ? -1 : 1)
          context.drawImage(video, x.from, y.from, x.length, y.length, 0, 0, x.size, y.size)
          context.restore()
        }
      }

      output.globalAlpha = reset || lastFrameAt === null
        ? 1
        : 1 - Math.exp(-Math.max(0, now - lastFrameAt) / AMBIENT_RESPONSE_MS)
      output.drawImage(frame, 0, 0)
      lastFrameAt = now
    }

    const onFrame = (now: number) => {
      if (lastFrameAt === null || now - lastFrameAt >= AMBIENT_FRAME_INTERVAL_MS) drawFrame(now)
      callback = video.requestVideoFrameCallback(onFrame)
    }
    const drawCurrentFrame = () => drawFrame(performance.now(), true)
    const observer = new ResizeObserver(drawCurrentFrame)
    observer.observe(canvas)
    video.addEventListener('loadeddata', drawCurrentFrame)
    video.addEventListener('seeked', drawCurrentFrame)
    drawCurrentFrame()
    callback = video.requestVideoFrameCallback(onFrame)
    return () => {
      observer.disconnect()
      video.removeEventListener('loadeddata', drawCurrentFrame)
      video.removeEventListener('seeked', drawCurrentFrame)
      video.cancelVideoFrameCallback(callback)
    }
  }, [videoRef, enabled, source, captionBand])

  return canvasRef
}
