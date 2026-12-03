import React, { useEffect, useState } from 'react'
import { ACCENT_PALETTE, useTheme, type AccentKey, type PlayerAmbilightMode } from '../../theme/ThemeContext'
import { Video } from '../../types'
import VolumeSlider from './VolumeSlider'
import { IntroDbSegment, getIntroDbSegmentKey, getIntroDbSegmentLabel, getIntroDbSegmentAccentClass } from '../../hooks/useIntroSkip'
import { AudioBoostProfile, AudioBoostIntensity, AUDIO_BOOST_PROFILES, AUDIO_BOOST_INTENSITIES } from '../../hooks/useAudioBoost'
import {
  SkipForward as SkipNext, Loader2, Rewind, Pause, Play, FastForward, Volume2, VolumeX, ListVideo, FolderOpen,
  Users, Info, Crop, RectangleHorizontal, Monitor, Sparkles, Zap, Wand2, PictureInPicture2,
  Minimize, Maximize, Clock, Activity, Magnet, Sun
} from 'lucide-react'

export type VideoEnhancerMode = 'off' | 'sharpness' | 'color' | 'both'

const ASPECT_MODE_LABEL = { contain: 'Fit', cover: 'Zoom', fill: 'Stretch' }
const ENHANCER_MODE_LABEL = { sharpness: 'Sharpness', color: 'Color', both: 'Sharpness and Color' }

export interface PlayerControlsProps {
  showControls: boolean
  hoverTime: number | null
  hoverPosition: number
  seekPreviewImageSrc: string | null
  seekPreviewLoading: boolean
  duration: number
  currentTime: number
  seekTrackRef: React.RefObject<HTMLDivElement>
  introDbSegments: IntroDbSegment[]
  isPlaying: boolean
  isHost: boolean
  roomId: string | null
  volume: number
  currentVideo: Video
  canControlPlayback: boolean
  showEpisodesPanel: boolean
  showMagnetsPanel: boolean
  showInfoPanel: boolean
  isTorrentStream: boolean
  aspectMode: 'cover' | 'fill' | 'contain'
  showAdvancedMenu: boolean
  showSpeedMenu: boolean
  fpsBoostEnabled: boolean
  motionStatus: string
  highSpeedMotionPaused: boolean
  audioBoostEnabled: boolean
  audioBoostProfile: AudioBoostProfile
  audioBoostIntensity: AudioBoostIntensity
  videoEnhancer: VideoEnhancerMode
  captionBandHeight: string
  ambientMode: PlayerAmbilightMode
  autoSkipIntroOutroEnabled: boolean
  playbackRate: number
  isPiPActive: boolean
  isPiPSupported: boolean
  isAnyFullscreen: boolean
  highSpeedPerformanceRate: number

  sleepTimerEnd: number | null
  showSleepMenu: boolean
  showStats: boolean

  handleProgressMouseMove: (e: React.MouseEvent<HTMLDivElement>) => void
  handleProgressMouseLeave: () => void
  handleProgressWheel: (e: React.WheelEvent<HTMLDivElement>) => void
  handleSeekChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  handleSeekMouseDown: () => void
  handleSeekMouseUp: (e: React.MouseEvent<HTMLInputElement> | React.TouchEvent<HTMLInputElement>) => void
  seek: (seconds: number) => void
  seekToTime: (time: number) => void
  togglePlay: (e: React.MouseEvent) => void
  handleVolumeChange: (value: number) => void
  toggleMute: () => void
  setShowEpisodesPanel: (show: boolean) => void
  setShowMagnetsPanel: (show: boolean) => void
  handleOpenFolder: () => void
  setShowWatchTogetherState: (show: boolean) => void
  handleToggleInfoPanel: () => void
  cycleAspectRatio: () => void
  setShowAdvancedMenu: (show: boolean) => void
  setShowSleepMenu: (show: boolean) => void
  setShowSpeedMenu: (show: boolean) => void
  setShowMediaMenu: (show: boolean) => void
  setFpsBoostEnabled: (enabled: boolean) => void
  setAudioBoostEnabled: (enabled: boolean) => void
  setAudioBoostProfile: (profile: AudioBoostProfile) => void
  setAudioBoostIntensity: (intensity: AudioBoostIntensity) => void
  setVideoEnhancer: (mode: VideoEnhancerMode) => void
  recoverVideo?: () => void
  cycleAmbientMode: () => void
  toggleAutoSkipIntroOutro: () => void
  changeSpeed: (rate: number) => void
  togglePictureInPicture: () => void
  toggleFullscreen: () => void

  setSleepTimerEnd: (time: number | null) => void
  setShowStats: (show: boolean) => void
}

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }
  return `${m}:${s.toString().padStart(2, '0')}`
}

export const PlayerControls: React.FC<PlayerControlsProps> = ({
  showControls,
  hoverTime,
  hoverPosition,
  seekPreviewImageSrc,
  seekPreviewLoading,
  duration,
  currentTime,
  seekTrackRef,
  introDbSegments,
  isPlaying,
  isHost,
  roomId,
  volume,
  currentVideo,
  canControlPlayback,
  showEpisodesPanel,
  showMagnetsPanel,
  showInfoPanel,
  isTorrentStream,
  aspectMode,
  showAdvancedMenu,
  showSpeedMenu,
  fpsBoostEnabled,
  motionStatus,
  highSpeedMotionPaused,
  audioBoostEnabled,
  audioBoostProfile,
  audioBoostIntensity,
  videoEnhancer,
  captionBandHeight,
  ambientMode,
  autoSkipIntroOutroEnabled,
  playbackRate,
  isPiPActive,
  isPiPSupported,
  isAnyFullscreen,
  highSpeedPerformanceRate,
  sleepTimerEnd,
  showSleepMenu,
  showStats,
  handleProgressMouseMove,
  handleProgressMouseLeave,
  handleProgressWheel,
  handleSeekChange,
  handleSeekMouseDown,
  handleSeekMouseUp,
  seek,
  togglePlay,
  handleVolumeChange,
  toggleMute,
  setShowEpisodesPanel,
  setShowMagnetsPanel,
  handleOpenFolder,
  setShowWatchTogetherState,
  handleToggleInfoPanel,
  cycleAspectRatio,
  setShowAdvancedMenu,
  setShowSleepMenu,
  setShowSpeedMenu,
  setShowMediaMenu,
  setFpsBoostEnabled,
  setAudioBoostEnabled,
  setAudioBoostProfile,
  setAudioBoostIntensity,
  setVideoEnhancer,
  recoverVideo,
  cycleAmbientMode,
  toggleAutoSkipIntroOutro,
  changeSpeed,
  togglePictureInPicture,
  toggleFullscreen,
  setSleepTimerEnd,
  setShowStats
}) => {
  const { accent, setAccent } = useTheme()
  const [, setTick] = useState(0)
  const controlsVisible = showControls
  
  useEffect(() => {
    if (!sleepTimerEnd) return
    const interval = setInterval(() => setTick(t => t + 1), 1000)
    return () => clearInterval(interval)
  }, [sleepTimerEnd])

  const [tourStep, setTourStep] = useState(0)

  useEffect(() => {
    const hasSeenTour = localStorage.getItem('hasSeenPlayerFeaturesTour_v1')
    if (!hasSeenTour) {
      setTourStep(2)
    }
  }, [])

  const nextTourStep = () => {
    if (tourStep === 3) {
      localStorage.setItem('hasSeenPlayerFeaturesTour_v1', 'true')
      setTourStep(0)
    } else {
      setTourStep(prev => prev + 1)
    }
  }

  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0

  return (
    <div
      data-open={controlsVisible}
      aria-hidden={!controlsVisible}
      style={{ bottom: captionBandHeight }}
      className={`player-control-bar absolute bottom-0 left-0 right-0 z-40 bg-gradient-to-t to-transparent px-4 pb-4 pt-12 lg:px-8 lg:pb-6 lg:pt-16 video-controls ${ambientMode === 'blackout' ? 'from-black/95' : 'from-black/50'} ${controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
    >
      {/* Progress Bar Wrapper */}
      <div 
        ref={seekTrackRef}
        style={{ '--playback-progress': progress } as React.CSSProperties}
        className="group/progress relative h-6 mb-4 flex items-center cursor-pointer"
        onMouseMove={handleProgressMouseMove}
        onMouseLeave={handleProgressMouseLeave}
        onWheel={handleProgressWheel}
      >
        {/* Hover Preview Tooltip */}
        <div 
          className={`absolute bottom-full mb-4 -translate-x-1/2 flex flex-col items-center pointer-events-none transition-opacity duration-200 z-30 ${hoverTime !== null ? 'opacity-100' : 'opacity-0'}`}
          style={{ left: `${hoverPosition}%` }}
        >
          <div className="w-48 aspect-video bg-black/80 rounded-lg overflow-hidden border border-white/20 shadow-2xl flex items-center justify-center relative">
            {seekPreviewImageSrc ? (
              <img
                src={seekPreviewImageSrc}
                className="w-full h-full object-cover"
                alt=""
                draggable={false}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-black/70 text-white/45">
                {seekPreviewLoading && <Loader2 size={18} className="animate-spin" />}
              </div>
            )}
            <div className="absolute bottom-1 bg-black/60 px-2 py-0.5 rounded text-[10px] font-bold text-white drop-shadow-md">
              {hoverTime !== null ? formatTime(hoverTime) : '0:00'}
            </div>
          </div>
        </div>

        <input 
          type="range"
          aria-label="Seek video"
          min="0"
          max={duration > 0 ? duration : 100}
          step="0.1"
          value={currentTime}
          onChange={handleSeekChange}
          onMouseDown={handleSeekMouseDown}
          onMouseUp={(e) => { handleSeekMouseUp(e); (e.target as HTMLElement).blur(); }}
          onTouchStart={handleSeekMouseDown}
          onTouchEnd={(e) => { handleSeekMouseUp(e); (e.target as HTMLElement).blur(); }}
          disabled={!isHost && roomId !== null}
          className={`absolute inset-0 w-full h-full opacity-0 z-20 ${!isHost && roomId !== null ? 'cursor-not-allowed' : 'cursor-pointer'}`}
        />
        
        <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1 bg-gray-600 rounded-full" />
        <div 
          className="playback-progress-fill absolute left-0 top-1/2 h-1 w-full origin-left -translate-y-1/2 rounded-full bg-primary group-hover/progress:h-1.5 transition-[height] duration-100 motion-reduce:transition-none"
        />
        {duration > 0 && introDbSegments.map(segment => {
          const startPercent = Math.max(0, Math.min(100, (segment.startSec / duration) * 100))
          const endPercent = Math.max(startPercent, Math.min(100, (segment.endSec / duration) * 100))
          return (
            <div
              key={getIntroDbSegmentKey(segment)}
              className={`absolute top-1/2 -translate-y-1/2 rounded-full h-1.5 pointer-events-none ${getIntroDbSegmentAccentClass(segment.type)}`}
              style={{
                left: `${startPercent}%`,
                width: `${Math.max(0.35, endPercent - startPercent)}%`
              }}
              title={`${getIntroDbSegmentLabel(segment.type)} ${formatTime(segment.startSec)} - ${formatTime(segment.endSec)}`}
            />
          )
        })}
        <div 
          className="playback-progress-thumb absolute w-3 h-3 -translate-x-1/2 bg-primary rounded-full shadow-lg opacity-0 group-hover/progress:opacity-100 transition-opacity top-1/2 -translate-y-1/2 z-10 group-hover/progress:scale-125"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <div className="workspace-transport flex flex-wrap items-center gap-2.5 lg:gap-3.5">
          <button type="button" onClick={() => seek(-10)} className="text-white transition-colors" aria-label="Rewind 10 seconds" title="Rewind 10s">
            <Rewind size={19} fill="currentColor" />
          </button>
          <button type="button" onClick={togglePlay} className="workspace-play-toggle player-accent-action transition-colors" aria-label={isPlaying ? 'Pause' : 'Play'} title={isPlaying ? 'Pause · Playing' : 'Play · Paused'}>
            {isPlaying ? <Pause size={23} fill="currentColor" /> : <Play size={23} fill="currentColor" />}
          </button>
          <button type="button" onClick={() => seek(10)} className="text-white transition-colors" aria-label="Forward 10 seconds" title="Forward 10s">
            <FastForward size={19} fill="currentColor" />
          </button>

          {/* Volume */}
          <div className="flex items-center space-x-2">
            <button
              onClick={(e) => { e.stopPropagation(); toggleMute() }}
              className="text-white hover:text-primary transition-colors flex-shrink-0"
              aria-label={volume === 0 ? 'Unmute' : 'Mute'}
              title={volume === 0 ? 'Volume · Muted' : 'Mute'}
            >
              {volume === 0 ? <VolumeX size={22} /> : <Volume2 size={22} />}
            </button>
            <VolumeSlider
              max={1}
              value={volume}
              aria-label="Volume"
              title={volume > 0 ? `Volume · ${Math.round(volume * 100)}%` : 'Volume'}
              onValueChange={handleVolumeChange}
              onClick={(e) => e.stopPropagation()}
              className="w-20 h-1 accent-primary cursor-pointer flex-shrink-0"
            />
          </div>

          <div className="text-xs font-medium tabular-nums text-gray-300">
            {formatTime(currentTime)} / {formatTime(duration)}
          </div>
        </div>

        <div className="player-control-actions ml-auto flex flex-wrap items-center justify-end gap-3 lg:gap-5">
          {/* Episodes or Queue */}
          {((currentVideo.type === 'series' && currentVideo.series_name) || Boolean(currentVideo.playlist && currentVideo.playlist.length > 1)) && (
            <button
              onClick={(e) => { e.stopPropagation(); setShowEpisodesPanel(!showEpisodesPanel); }}
              className={`transition-colors flex items-center ${showEpisodesPanel ? 'text-primary' : 'text-white hover:text-primary'}`}
              title={`${currentVideo.playlist ? 'Queue' : 'Episodes'}${showEpisodesPanel ? ' · Open' : ''}`}
            >
              <ListVideo size={22} className="opacity-90 hover:opacity-100" />
            </button>
          )}

          {/* Magnets */}
          {(currentVideo.type === 'series' || isTorrentStream) && (
            <button
              onClick={(e) => { e.stopPropagation(); setShowMagnetsPanel(!showMagnetsPanel); }}
              className={`transition-colors flex items-center ${showMagnetsPanel ? 'text-primary' : 'text-white hover:text-primary'}`}
              title={showMagnetsPanel ? 'Magnets · Open' : 'Magnets'}
            >
              <Magnet size={22} className="opacity-90 hover:opacity-100" />
            </button>
          )}

          {/* Open Folder */}
          {!isTorrentStream && (
            <button
              onClick={(e) => { e.stopPropagation(); handleOpenFolder(); }}
              className="text-white hover:text-primary transition-colors"
              title="Open in Explorer"
            >
              <FolderOpen size={22} className="opacity-90 hover:opacity-100" />
            </button>
          )}

          {/* Watch Together */}
          <button
            onClick={(e) => { e.stopPropagation(); setShowWatchTogetherState(true); }}
            className={`transition-colors ${roomId !== null ? 'text-primary' : 'text-white hover:text-primary'}`}
            title={roomId !== null ? 'Watch Together · Connected' : 'Watch Together'}
          >
            <Users size={22} className="opacity-90 hover:opacity-100" />
          </button>

          {/* Media Info */}
          <button
            onClick={(e) => { e.stopPropagation(); handleToggleInfoPanel(); }}
            className={`transition-colors ${showInfoPanel ? 'text-primary' : 'text-white hover:text-primary'}`}
            title={showInfoPanel ? 'Media Info · Open' : 'Media Info'}
          >
            <Info size={22} className="opacity-90 hover:opacity-100" />
          </button>

          <button 
            onClick={(e) => { e.stopPropagation(); cycleAspectRatio(); }}
            className="text-white hover:text-primary transition-colors flex items-center"
            title={`Aspect Ratio · ${ASPECT_MODE_LABEL[aspectMode]}`}
          >
            {aspectMode === 'cover' ? <Crop size={22} className="opacity-90 hover:opacity-100" />
             : aspectMode === 'fill' ? <RectangleHorizontal size={22} className="opacity-90 hover:opacity-100" />
             : <Monitor size={22} className="opacity-90 hover:opacity-100" />}
          </button>

          <div className="relative flex items-center">
            <button
              onClick={(e) => {
                e.stopPropagation()
                setShowSleepMenu(!showSleepMenu)
              }}
              className={`transition-colors flex items-center relative ${sleepTimerEnd || showSleepMenu ? 'text-primary' : 'text-white hover:text-primary'}`}
              title={sleepTimerEnd && sleepTimerEnd > Date.now() ? 'Sleep Timer · On' : 'Sleep Timer'}
            >
              <Clock size={22} className="opacity-90 hover:opacity-100" />
              {sleepTimerEnd && (() => {
                const msLeft = sleepTimerEnd - Date.now()
                if (msLeft <= 0) return null
                const minsLeft = Math.floor(msLeft / 60000)
                const secsLeft = Math.floor(msLeft / 1000)
                const text = minsLeft > 0 ? `${minsLeft}m` : `${secsLeft}s`
                return (
                  <span className="player-accent-action absolute -top-2 -right-2 text-[9px] font-bold px-1 rounded-sm shadow-md">
                    {text}
                  </span>
                )
              })()}
            </button>

            {tourStep === 2 && (
              <div className="absolute bottom-full mb-4 left-1/2 -translate-x-1/2 w-64 bg-primary text-[var(--player-accent-foreground)] p-4 rounded-xl shadow-2xl z-50 animate-in fade-in zoom-in-95">
                <h4 className="font-black text-[15px] mb-1 leading-tight tracking-tight">New: Sleep Timer ⏱️</h4>
                <p className="text-[12px] font-medium mb-3 opacity-85">Set an automatic timer to pause the player so you don't lose your spot when falling asleep.</p>
                <button onClick={(e) => { e.stopPropagation(); nextTourStep(); }} className="w-full bg-black text-white rounded-md py-2 text-[11px] uppercase tracking-wider font-bold hover:bg-black/80 transition-colors">Got it</button>
                <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-primary" />
              </div>
            )}

            {showSleepMenu && (
              <div 
                className="absolute bottom-full right-0 mb-6 bg-[#111111]/90 backdrop-blur-2xl rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.6)] border border-white/10 player-menu-popup overflow-hidden z-50 animate-in fade-in slide-in-from-bottom-2 duration-300 w-[240px]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-4 py-3 border-b border-white/5 bg-white/[0.02]">
                  <div className="flex items-center space-x-2">
                    <Clock size={14} className="text-primary" />
                    <h3 className="text-[10px] font-black text-white uppercase tracking-[0.2em]">Sleep Timer</h3>
                  </div>
                </div>
                
                <div className="p-2 space-y-1">
                  <div className="grid grid-cols-4 gap-1">
                    {[15, 30, 45, 60].map((mins) => {
                      const isActive = sleepTimerEnd !== null && Math.abs(sleepTimerEnd - (Date.now() + mins * 60000)) < 60000
                      return (
                        <button
                          key={mins}
                          title={isActive ? `${mins} minutes · Active` : `${mins} minutes`}
                          onClick={(e) => {
                            e.stopPropagation()
                            setSleepTimerEnd(Date.now() + mins * 60000)
                            setShowSleepMenu(false)
                          }}
                          className={`rounded-md py-1.5 text-[11px] font-bold transition-all ${
                            isActive 
                              ? 'bg-primary/20 text-primary'
                              : 'bg-white/5 text-white/60 hover:bg-white/10 hover:text-white/90'
                          }`}
                        >
                          {mins}m
                        </button>
                      )
                    })}
                  </div>
                  
                  <div className="pt-2 px-1 pb-1">
                    <p className="text-[10px] font-bold tracking-tight text-white/50 mb-1.5 uppercase">Custom Time</p>
                    <div className="flex space-x-2">
                      <input 
                        type="number"
                        min="1"
                        max="720"
                        placeholder="Minutes"
                        className="w-full bg-white/5 border border-white/10 rounded-md px-2 py-1.5 text-[11px] text-white placeholder-white/30 focus:border-primary/50"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const val = parseInt(e.currentTarget.value)
                            if (!isNaN(val) && val > 0) {
                              setSleepTimerEnd(Date.now() + val * 60000)
                              setShowSleepMenu(false)
                            }
                          }
                        }}
                      />
                    </div>
                  </div>

                  <div className="pt-1 mt-1 border-t border-white/5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setSleepTimerEnd(null)
                        setShowSleepMenu(false)
                      }}
                      className={`w-full rounded-md py-1.5 text-[11px] font-bold transition-all ${
                        sleepTimerEnd === null 
                          ? 'bg-white/10 text-white' 
                          : 'text-white/40 hover:bg-white/10 hover:text-white/80'
                      }`}
                    >
                      Turn Off Timer
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="relative flex items-center">
            {showAdvancedMenu && (
              <div 
                className="absolute bottom-full right-0 mb-6 bg-[#111111]/90 backdrop-blur-2xl rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.6)] border border-white/10 player-menu-popup overflow-hidden z-50 animate-in fade-in slide-in-from-bottom-2 duration-300 w-[280px]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-4 py-3 border-b border-white/5 bg-white/[0.02]">
                  <div className="flex items-center space-x-2">
                    <Sparkles size={14} className="text-primary" />
                    <h3 className="text-[10px] font-black text-white uppercase tracking-[0.2em]">Advanced Settings</h3>
                  </div>
                </div>
                
                <div className="max-h-[65vh] space-y-1 overflow-y-auto p-2">
                  <label className="mx-1 mb-2 flex items-center justify-between gap-2 rounded-lg bg-primary/10 p-2">
                    <span className="shrink-0 text-[11px] font-semibold text-primary">App & player color</span>
                    <select
                      value={accent}
                      onChange={(event) => setAccent(event.target.value as AccentKey)}
                      className="min-w-0 rounded-md border border-primary/30 bg-[#121218] px-1.5 py-1 text-[11px] text-white"
                    >
                      {ACCENT_PALETTE.map(({ id, name }) => (
                        <option key={id} value={id}>{name}</option>
                      ))}
                    </select>
                  </label>
                  {highSpeedMotionPaused && (
                    <div className="mx-1 mb-2 rounded-xl border border-emerald-400/15 bg-emerald-400/10 px-3 py-2">
                      <p className="text-[10px] font-black uppercase tracking-widest text-emerald-200">Performance Mode</p>
                      <p className="mt-0.5 text-[10px] font-medium leading-snug text-white/55">FPS Boost resumes below {highSpeedPerformanceRate}x. Sharpness and vibrance stay on.</p>
                    </div>
                  )}

                  {/* Stats for Nerds */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setShowStats(!showStats)
                    }}
                    title={showStats ? 'Stats for Nerds · On' : 'Stats for Nerds'}
                    className={`w-full flex items-center justify-between px-3 py-3 rounded-xl transition-all duration-200 group ${showStats ? 'bg-primary/10 text-primary' : 'text-white/60 hover:bg-white/5 hover:text-white'}`}
                  >
                    <div className="flex items-center space-x-3">
                      <Activity size={18} className={showStats ? "text-primary" : "text-white/30"} />
                      <div className="text-left">
                        <p className="text-[13px] font-bold tracking-tight">Stats for Nerds</p>
                        <p className="text-[10px] opacity-50 font-medium">Resolution, FPS, Drops</p>
                      </div>
                    </div>
                    <div className={`flex-shrink-0 w-8 h-5 rounded-full relative transition-colors duration-300 ${showStats ? 'bg-primary' : 'bg-white/10'}`}>
                      <div className={`absolute top-1 left-1 w-3 h-3 rounded-full bg-white transition-transform duration-300 ${showStats ? 'translate-x-3' : 'translate-x-0'}`} />
                    </div>
                  </button>

                  {currentVideo.type === 'series' && canControlPlayback && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleAutoSkipIntroOutro()
                      }}
                      aria-pressed={autoSkipIntroOutroEnabled}
                      className={`w-full flex items-center justify-between px-3 py-3 rounded-xl transition-all duration-200 group ${autoSkipIntroOutroEnabled ? 'bg-primary/10 text-primary' : 'text-white/60 hover:bg-white/5 hover:text-white'}`}
                      title={autoSkipIntroOutroEnabled ? 'Auto Skip Intro/Outro · On' : 'Auto Skip Intro/Outro'}
                    >
                      <div className="flex items-center space-x-3">
                        <SkipNext size={18} className={autoSkipIntroOutroEnabled ? "text-primary" : "text-white/30"} />
                        <div className="text-left">
                          <p className="text-[13px] font-bold tracking-tight">Auto Skip</p>
                          <p className="text-[10px] opacity-50 font-medium">Intros & credits</p>
                        </div>
                      </div>
                      <div className={`flex-shrink-0 w-10 h-5 rounded-full relative transition-colors duration-300 ${autoSkipIntroOutroEnabled ? 'bg-primary' : 'bg-white/10'}`}>
                        <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform duration-300 ${autoSkipIntroOutroEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                      </div>
                    </button>
                  )}

                  {/* FPS Boost Toggle */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      const nextEnabled = !fpsBoostEnabled
                      setFpsBoostEnabled(nextEnabled)
                    }}
                    aria-pressed={fpsBoostEnabled}
                    title={highSpeedMotionPaused ? 'FPS Boost paused' : motionStatus}
                    className={`w-full flex items-center justify-between px-3 py-3 rounded-xl transition-all duration-200 group ${fpsBoostEnabled ? 'bg-primary/10 text-primary' : 'text-white/60 hover:bg-white/5 hover:text-white'}`}
                  >
                    <div className="flex items-center space-x-3">
                      <Zap size={18} className={fpsBoostEnabled ? "text-primary" : "text-white/30"} />
                      <div className="text-left">
                        <p className="text-[13px] font-bold tracking-tight">FPS Boost</p>
                        <p className="text-[10px] opacity-50 font-medium">{highSpeedMotionPaused ? 'Paused at high playback speed' : motionStatus}</p>
                      </div>
                    </div>
                    <div className={`flex-shrink-0 w-8 h-5 rounded-full relative transition-colors duration-300 ${fpsBoostEnabled ? 'bg-primary' : 'bg-white/10'}`}>
                      <div className={`absolute top-1 left-1 w-3 h-3 rounded-full bg-white transition-transform duration-300 ${fpsBoostEnabled ? 'translate-x-3' : 'translate-x-0'}`} />
                    </div>
                  </button>

                  {/* Audio Boost */}
                  <button
                    onClick={(e) => { e.stopPropagation(); setAudioBoostEnabled(!audioBoostEnabled); }}
                    title={audioBoostEnabled ? `Audio Boost · ${AUDIO_BOOST_PROFILES[audioBoostProfile].label}` : 'Audio Boost'}
                    className={`w-full flex items-center justify-between px-3 py-3 rounded-xl transition-all duration-200 group ${audioBoostEnabled ? 'bg-primary/10 text-primary' : 'text-white/60 hover:bg-white/5 hover:text-white'}`}
                  >
                    <div className="flex items-center space-x-3">
                      <Volume2 size={18} className={audioBoostEnabled ? "text-primary" : "text-white/30"} />
                      <div className="text-left">
                        <p className="text-[13px] font-bold tracking-tight">Audio Boost</p>
                        <p className="text-[10px] opacity-50 font-medium">Dialogue & loudness</p>
                      </div>
                    </div>
                    <div className={`flex-shrink-0 w-8 h-5 rounded-full relative transition-colors duration-300 ${audioBoostEnabled ? 'bg-primary' : 'bg-white/10'}`}>
                      <div className={`absolute top-1 left-1 w-3 h-3 rounded-full bg-white transition-transform duration-300 ${audioBoostEnabled ? 'translate-x-3' : 'translate-x-0'}`} />
                    </div>
                  </button>

                  {audioBoostEnabled && (
                    <div className="space-y-2 px-1 pb-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        {(Object.entries(AUDIO_BOOST_PROFILES) as [AudioBoostProfile, typeof AUDIO_BOOST_PROFILES[AudioBoostProfile]][]).map(([profileKey, profile]) => (
                          <button
                            key={profileKey}
                            onClick={(e) => {
                              e.stopPropagation()
                              setAudioBoostProfile(profileKey)
                            }}
                            className={`min-w-0 rounded-lg px-2 py-2 text-left transition-all duration-200 ${
                              audioBoostProfile === profileKey
                                ? 'bg-primary/15 text-primary ring-1 ring-primary/30'
                                : 'bg-white/5 text-white/55 hover:bg-white/10 hover:text-white'
                            }`}
                            title={audioBoostProfile === profileKey ? `${profile.label} · Selected` : profile.label}
                          >
                            <p className="truncate text-[11px] font-black uppercase tracking-wide">{profile.label}</p>
                            <p className="truncate text-[9px] font-semibold opacity-55">{profile.detail}</p>
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(Object.entries(AUDIO_BOOST_INTENSITIES) as [AudioBoostIntensity, typeof AUDIO_BOOST_INTENSITIES[AudioBoostIntensity]][]).map(([intensityKey, intensity]) => (
                          <button
                            key={intensityKey}
                            onClick={(e) => {
                              e.stopPropagation()
                              setAudioBoostIntensity(intensityKey)
                            }}
                            title={audioBoostIntensity === intensityKey ? `${intensity.label} · Selected` : intensity.label}
                            className={`rounded-lg px-2 py-1.5 text-center text-[10px] font-black uppercase tracking-wide transition-all duration-200 ${
                              audioBoostIntensity === intensityKey
                                ? 'bg-white/15 text-white ring-1 ring-white/25'
                                : 'bg-white/5 text-white/45 hover:bg-white/10 hover:text-white/70'
                            }`}
                          >
                            {intensity.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 rounded-xl bg-white/5 p-3">
                    <button
                      type="button"
                      aria-pressed={videoEnhancer !== 'off'}
                      title={videoEnhancer === 'off' ? 'Video Enhancer' : `Video Enhancer · ${ENHANCER_MODE_LABEL[videoEnhancer]}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        setVideoEnhancer(videoEnhancer === 'off' ? 'both' : 'off')
                      }}
                      className="flex w-full items-center justify-between gap-2 text-[13px] font-bold text-white"
                    >
                      <span className="flex items-center gap-2"><Wand2 size={16} />Video Enhancer</span>
                      <span className={videoEnhancer === 'off' ? 'text-white/45' : 'text-primary'}>
                        {videoEnhancer === 'off' ? 'Off' : 'On'}
                      </span>
                    </button>
                    <div className="grid grid-cols-3 gap-1" role="group" aria-label="Video Enhancer preset">
                      {(['sharpness', 'color', 'both'] as const).map(mode => (
                        <button
                          type="button"
                          key={mode}
                          aria-pressed={videoEnhancer === mode}
                          title={videoEnhancer === mode ? `${ENHANCER_MODE_LABEL[mode]} · Selected` : ENHANCER_MODE_LABEL[mode]}
                          onClick={(e) => {
                            e.stopPropagation()
                            setVideoEnhancer(mode)
                          }}
                          className={`rounded-md px-1 py-2 text-[11px] font-semibold capitalize ${videoEnhancer === mode ? 'bg-primary/20 text-primary' : 'bg-white/5 text-white/65 hover:bg-white/10'}`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                  {recoverVideo && (
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-xl bg-white/5 p-3 text-left text-[13px] font-semibold text-white hover:bg-white/10"
                      onClick={event => {
                        event.stopPropagation()
                        setShowAdvancedMenu(false)
                        recoverVideo()
                      }}
                    >
                      <Monitor size={16} /> Restart picture with software decoding
                    </button>
                  )}
                </div>

                <div className="px-4 py-2 border-t border-white/5 bg-white/[0.01]">
                  <span className="text-[9px] font-black text-primary/60 uppercase tracking-widest">Beta Features</span>
                </div>
              </div>
            )}
            <button 
              onClick={(e) => { 
                e.stopPropagation(); 
                setShowMediaMenu(false);
                setShowSpeedMenu(false);
                setShowAdvancedMenu(!showAdvancedMenu); 
              }}
              className={`transition-colors flex items-center ${showAdvancedMenu ? 'text-primary' : 'text-white hover:text-primary'}`}
              title={showAdvancedMenu ? 'Advanced Settings · Open' : 'Advanced Settings'}
            >
              <Sparkles size={22} className={showAdvancedMenu ? "opacity-100" : "opacity-90 hover:opacity-100"} />
            </button>
            {tourStep === 3 && (
              <div className="absolute bottom-full right-0 mb-4 w-64 bg-primary text-[var(--player-accent-foreground)] p-4 rounded-xl shadow-2xl z-50 animate-in fade-in zoom-in-95">
                <h4 className="font-black text-[15px] mb-1 leading-tight tracking-tight">New: Stats for Nerds 📊</h4>
                <p className="text-[12px] font-medium mb-3 opacity-85">Geek out with real-time video stats like framerate and resolution. Find it here in Advanced Settings.</p>
                <button onClick={(e) => { e.stopPropagation(); nextTourStep(); }} className="w-full bg-black text-white rounded-md py-2 text-[11px] uppercase tracking-wider font-bold hover:bg-black/80 transition-colors">Got it</button>
                <div className="absolute top-full right-[2px] border-8 border-transparent border-t-primary" />
              </div>
            )}
          </div>
          <div className="relative flex items-center">
            {showSpeedMenu && (
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-6 bg-[#111111]/90 backdrop-blur-2xl rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.6)] border border-white/10 player-menu-popup overflow-hidden min-w-[140px] z-50 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="px-4 py-3 border-b border-white/5 bg-white/[0.02]">
                  <div className="flex items-center space-x-2">
                    <FastForward size={14} className="text-primary" />
                    <h3 className="text-[10px] font-black text-white uppercase tracking-[0.2em]">Speed</h3>
                  </div>
                </div>
                <div className="p-1.5 max-h-56 overflow-y-auto custom-scrollbar flex flex-col space-y-0.5">
                  {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4, 4.5, 5].map((rate) => (
                    <button
                      key={rate}
                      title={`${rate === 1 ? 'Normal' : `${rate}×`}${playbackRate === rate ? ' · Selected' : ''}`}
                      onClick={(e) => { e.stopPropagation(); changeSpeed(rate); }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-[12px] font-bold transition-all duration-200 ${playbackRate === rate ? 'bg-primary/15 text-primary' : 'text-white/60 hover:bg-white/5 hover:text-white'}`}
                    >
                      {rate === 1 ? 'Normal' : `${rate}x`}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button 
              onClick={(e) => { 
                e.stopPropagation(); 
                setShowMediaMenu(false); 
                setShowAdvancedMenu(false);
                setShowSpeedMenu(!showSpeedMenu); 
              }}
              className={`text-white transition-colors text-sm font-bold w-12 flex justify-center ${showSpeedMenu ? 'text-primary' : 'hover:text-primary'}`}
              title={`Playback Speed · ${playbackRate}×`}
            >
              {playbackRate}x
            </button>
          </div>

          <button
            type="button"
            aria-label="Ambient"
            aria-keyshortcuts="A"
            aria-pressed={ambientMode !== 'blackout'}
            title={ambientMode === 'blackout' ? 'Ambient (A)' : `Ambient · ${ambientMode === 'bright' ? 'Bright' : 'Dark'} (A)`}
            onClick={(e) => {
              e.stopPropagation()
              cycleAmbientMode()
            }}
            className={`transition-colors ${ambientMode === 'blackout' ? 'text-white hover:text-primary' : 'text-primary'}`}
          >
            <Sun size={22} aria-hidden="true" />
          </button>

          <button
            onClick={(e) => { e.stopPropagation(); togglePictureInPicture(); }}
            disabled={!isPiPSupported}
            className={`transition-colors ${isPiPActive ? 'text-primary' : isPiPSupported ? 'text-white hover:text-primary' : 'text-white/30 cursor-not-allowed'}`}
            aria-label={isPiPActive ? 'Exit Picture-in-Picture' : 'Picture-in-Picture'}
            title={isPiPActive ? 'Picture-in-Picture · On' : 'Picture-in-Picture'}
          >
            <PictureInPicture2 size={24} />
          </button>

          <button onClick={(e) => { e.stopPropagation(); toggleFullscreen(); }} className="text-white hover:text-primary transition-colors" aria-label={isAnyFullscreen ? 'Exit Fullscreen' : 'Fullscreen'} title={isAnyFullscreen ? 'Fullscreen · On' : 'Fullscreen'}>
            {isAnyFullscreen ? <Minimize size={24} /> : <Maximize size={24} />}
          </button>

        </div>
      </div>
    </div>
  )
}
