import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react'

export type AppTheme = 'dark' | 'light'

export type AccentKey =
  | 'amethyst'
  | 'indigo'
  | 'azure'
  | 'emerald'
  | 'solaris'
  | 'tangerine'
  | 'crimson'
  | 'white'
  | 'fuchsia'

export interface AccentDef {
  id: AccentKey
  name: string
  hex: string
  rgb: string
  secondaryRgb: string
}

const DEFAULT_ACCENT = 'emerald'
const defaultAccent: AccentDef = {
  id: DEFAULT_ACCENT,
  name: 'Green',
  hex: '#22c55e',
  rgb: '34 197 94',
  secondaryRgb: '22 163 74',
}

export const ACCENT_PALETTE: AccentDef[] = [
  {
    id: 'amethyst',
    name: 'Violet',
    hex: '#8b5cf6',
    rgb: '139 92 246',
    secondaryRgb: '168 85 247',
  },
  {
    id: 'indigo',
    name: 'Indigo',
    hex: '#6366f1',
    rgb: '99 102 241',
    secondaryRgb: '79 70 229',
  },
  {
    id: 'azure',
    name: 'Blue',
    hex: '#007aff',
    rgb: '0 122 255',
    secondaryRgb: '59 130 246',
  },
  defaultAccent,
  {
    id: 'solaris',
    name: 'Yellow',
    hex: '#facc15',
    rgb: '250 204 21',
    secondaryRgb: '234 179 8',
  },
  {
    id: 'tangerine',
    name: 'Orange',
    hex: '#f97316',
    rgb: '249 115 22',
    secondaryRgb: '234 88 12',
  },
  {
    id: 'crimson',
    name: 'Red',
    hex: '#e50914',
    rgb: '229 9 20',
    secondaryRgb: '185 28 28',
  },
  {
    id: 'white',
    name: 'White',
    hex: '#ffffff',
    rgb: '255 255 255',
    secondaryRgb: '210 210 210',
  },
  {
    id: 'fuchsia',
    name: 'Pink',
    hex: '#ec4899',
    rgb: '236 72 153',
    secondaryRgb: '219 39 119',
  },
]

const LEGACY_ACCENTS = new Map<string, AccentKey>([
  ['glacier', 'azure'],
  ['voltage', DEFAULT_ACCENT],
  ['terracotta', 'tangerine'],
  ['platinum', 'white'],
])

export type HaloIntensityKey = 'stealth' | 'whisper' | 'theater' | 'supercharged'

export type PlayerAmbilightMode = 'blackout' | 'bright' | 'dark'

export interface HaloIntensityPreset {
  id: HaloIntensityKey
  label: string
  sublabel: string
  baseOpacity: number
}

export const HALO_INTENSITY_PRESETS: HaloIntensityPreset[] = [
  {
    id: 'stealth',
    label: 'Stealth',
    sublabel: 'Off (0%)',
    baseOpacity: 0,
  },
  {
    id: 'whisper',
    label: 'Whisper',
    sublabel: 'Gentle (35%)',
    baseOpacity: 0.35,
  },
  {
    id: 'theater',
    label: 'Theater Aura',
    sublabel: 'Balanced (75%)',
    baseOpacity: 0.75,
  },
  {
    id: 'supercharged',
    label: 'Supercharged',
    sublabel: 'Max Punch (100%)',
    baseOpacity: 1.0,
  },
]

const THEME_STORAGE_KEY = 'mycinema_theme'
const ACCENT_STORAGE_KEY = 'mycinema_accent_tint'
const HALO_INTENSITY_STORAGE_KEY = 'mycinema_halo_intensity'
const HALO_DIFFUSION_STORAGE_KEY = 'mycinema_halo_diffusion'
const HALO_CHROMA_STORAGE_KEY = 'mycinema_halo_chroma'
const PLAYER_AMBILIGHT_MODE_KEY = 'mycinema_player_ambilight_mode'
const HALO_BREATHING_KEY = 'mycinema_halo_breathing'
const DETAIL_AMBIENT_SHADE_KEY = 'mycinema_detail_ambient_shade'
const FLUID_AMBIENT_STORAGE_KEY = 'mycinema_fluid_ambient_enabled'
const ATMOSPHERIC_STUDIO_STORAGE_KEY = 'mycinema_atmospheric_studio_enabled'

export interface ThemeContextValue {
  // Existing Base Theme (Untouched)
  theme: AppTheme
  setTheme: (t: AppTheme) => void
  toggleTheme: () => void

  // Atmospheric Cinematic Studio Master Toggle
  atmosphericStudioEnabled: boolean
  setAtmosphericStudioEnabled: (enabled: boolean) => void

  // Atmospheric Lighting & Accent Studio
  accent: AccentKey
  setAccent: (a: AccentKey) => void
  currentAccent: AccentDef

  haloIntensity: HaloIntensityKey
  setHaloIntensity: (h: HaloIntensityKey) => void
  currentHaloPreset: HaloIntensityPreset

  haloDiffusion: number
  setHaloDiffusion: (d: number) => void

  haloChroma: number
  setHaloChroma: (c: number) => void

  // In-Player Theater Ambilight
  playerAmbilightMode: PlayerAmbilightMode
  setPlayerAmbilightMode: (m: PlayerAmbilightMode) => void

  // Organic Breathing Pulse
  haloBreathing: boolean
  setHaloBreathing: (b: boolean) => void

  // Movie Details Ambient Shades (Theme ambient vs Classic black)
  detailAmbientShade: boolean
  setDetailAmbientShade: (enabled: boolean) => void

  // Dynamic Fluid Light (Native WebGL 30fps mesh gradient)
  fluidAmbient: boolean
  setFluidAmbient: (enabled: boolean) => void

  resetToDefaults: () => void
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  setTheme: () => {},
  toggleTheme: () => {},
  atmosphericStudioEnabled: true,
  setAtmosphericStudioEnabled: () => {},
  accent: DEFAULT_ACCENT,
  setAccent: () => {},
  currentAccent: defaultAccent,
  haloIntensity: 'theater',
  setHaloIntensity: () => {},
  currentHaloPreset: HALO_INTENSITY_PRESETS[2],
  haloDiffusion: 250,
  setHaloDiffusion: () => {},
  haloChroma: 110,
  setHaloChroma: () => {},
  playerAmbilightMode: 'bright',
  setPlayerAmbilightMode: () => {},
  haloBreathing: false,
  setHaloBreathing: () => {},
  detailAmbientShade: true,
  setDetailAmbientShade: () => {},
  fluidAmbient: true,
  setFluidAmbient: () => {},
  resetToDefaults: () => {},
})

const VALID_THEMES: AppTheme[] = ['dark', 'light']

const getInitialTheme = (): AppTheme => {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as AppTheme
    if (VALID_THEMES.includes(saved)) return saved
  } catch {}
  return 'dark'
}

const getInitialAccent = (): AccentKey => {
  try {
    const saved = localStorage.getItem(ACCENT_STORAGE_KEY)
    const current = ACCENT_PALETTE.find((accent) => accent.id === saved)
    if (current) return current.id
    const migrated = saved && LEGACY_ACCENTS.get(saved)
    if (migrated) return migrated
  } catch {}
  return DEFAULT_ACCENT
}

const getInitialHaloIntensity = (): HaloIntensityKey => {
  try {
    const saved = localStorage.getItem(HALO_INTENSITY_STORAGE_KEY) as HaloIntensityKey
    if (HALO_INTENSITY_PRESETS.some((p) => p.id === saved)) return saved
  } catch {}
  return 'theater'
}

const getInitialClampedNumber = (key: string, defaultVal: number): number => {
  try {
    const saved = localStorage.getItem(key)
    if (saved !== null) {
      const parsed = parseInt(saved, 10)
      if (Number.isFinite(parsed) && parsed >= 50 && parsed <= 250) {
        return parsed
      }
    }
  } catch {}
  return defaultVal
}

const getInitialPlayerAmbilightMode = (): PlayerAmbilightMode => {
  try {
    const saved = localStorage.getItem(PLAYER_AMBILIGHT_MODE_KEY)
    if (saved === 'blackout' || saved === 'dark') return saved
  } catch {}
  return 'bright'
}

const getInitialHaloBreathing = (): boolean => {
  try {
    return localStorage.getItem(HALO_BREATHING_KEY) === 'true'
  } catch {}
  return false
}

const getInitialDetailAmbientShade = (): boolean => {
  return false // Always classic black shades for Detail Screen
}

const getInitialFluidAmbient = (): boolean => {
  try {
    const saved = localStorage.getItem(FLUID_AMBIENT_STORAGE_KEY)
    if (saved !== null) return saved === 'true'
  } catch {}
  return true // Default: ON (Dynamic Fluid Light)
}

const getInitialAtmosphericStudioEnabled = (): boolean => {
  try {
    const saved = localStorage.getItem(ATMOSPHERIC_STUDIO_STORAGE_KEY)
    if (saved !== null) return saved === 'true'
  } catch {}
  return true // Default: ON
}

function applyAccent(root: HTMLElement, accent: AccentDef): void {
  const [red, green, blue] = accent.rgb.split(' ').map((value) => {
    const channel = Number(value) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue

  root.setAttribute('data-accent', accent.id)
  root.style.setProperty('--c-accent', accent.rgb)
  root.style.setProperty('--c-accent-hex', accent.hex)
  root.style.setProperty('--c-accent-secondary', accent.secondaryRgb)
  root.style.setProperty('--c-on-accent', luminance > 0.179 ? '#000' : '#fff')
}

/**
 * Synchronously applies the saved theme and accent variables to document.documentElement
 * BEFORE React mounts or paints the first frame. This completely eliminates any FOUC or
 * momentary flash of default colors on startup.
 */
export const applyEarlyTheme = (): void => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const root = document.documentElement

  // 1. Base theme class & colorScheme
  const theme = getInitialTheme()
  root.classList.remove('light', 'dark', 'glass', 'glass-light')
  if (theme === 'light') {
    root.classList.add('light')
    root.style.colorScheme = 'light'
  } else {
    root.classList.add('dark')
    root.style.colorScheme = 'dark'
  }

  // 2. Atmospheric & Accent variables
  const accent = getInitialAccent()
  const currentAccent = ACCENT_PALETTE.find((a) => a.id === accent) ?? defaultAccent
  applyAccent(root, currentAccent)
  const atmosphericStudioEnabled = getInitialAtmosphericStudioEnabled()
  if (!atmosphericStudioEnabled) {
    root.setAttribute('data-atmospheric-studio', 'disabled')
    root.setAttribute('data-halo-intensity', 'stealth')
    root.setAttribute('data-detail-shade', 'black')


    root.style.setProperty('--c-ambient', theme === 'light' ? '241 243 246' : '8 13 22')
    root.style.setProperty('--c-ambient-hex', theme === 'light' ? '#f1f3f6' : '#080d16')
    root.style.setProperty('--c-ambient-secondary', theme === 'light' ? '241 243 246' : '8 13 22')

    root.style.setProperty('--halo-opacity', '0')
    root.style.setProperty('--halo-diffusion', '1.00')
    root.style.setProperty('--halo-chroma', '1.00')
    return
  }

  const haloIntensity = getInitialHaloIntensity()
  const currentHaloPreset =
    HALO_INTENSITY_PRESETS.find((p) => p.id === haloIntensity) || HALO_INTENSITY_PRESETS[2]
  const haloDiffusion = getInitialClampedNumber(HALO_DIFFUSION_STORAGE_KEY, 250)
  const haloChroma = getInitialClampedNumber(HALO_CHROMA_STORAGE_KEY, 110)
  const detailAmbientShade = getInitialDetailAmbientShade()
  const fluidAmbient = getInitialFluidAmbient()

  root.setAttribute('data-atmospheric-studio', 'enabled')
  const baseOpacity = currentHaloPreset.baseOpacity
  const chromaMultiplier = 0.4 + (haloChroma / 100) * 0.6
  const computedOpacity = Math.min(1.2, baseOpacity * chromaMultiplier)


  root.style.setProperty('--c-ambient', currentAccent.rgb)
  root.style.setProperty('--c-ambient-hex', currentAccent.hex)
  root.style.setProperty('--c-ambient-secondary', currentAccent.secondaryRgb)

  root.style.setProperty('--halo-opacity', computedOpacity.toFixed(3))
  root.style.setProperty('--halo-diffusion', (haloDiffusion / 100).toFixed(2))
  root.style.setProperty('--halo-chroma', (haloChroma / 100).toFixed(2))

  root.setAttribute('data-halo-intensity', haloIntensity)
  root.setAttribute('data-detail-shade', 'black')
  root.setAttribute('data-fluid-ambient', fluidAmbient ? 'enabled' : 'disabled')
}

// Immediate execution when module is evaluated
applyEarlyTheme()

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<AppTheme>(getInitialTheme)
  const [atmosphericStudioEnabled, setAtmosphericStudioEnabledState] = useState<boolean>(getInitialAtmosphericStudioEnabled)
  const [accent, setAccentState] = useState<AccentKey>(getInitialAccent)
  const [haloIntensity, setHaloIntensityState] = useState<HaloIntensityKey>(getInitialHaloIntensity)
  const [haloDiffusion, setHaloDiffusionState] = useState<number>(() =>
    getInitialClampedNumber(HALO_DIFFUSION_STORAGE_KEY, 250),
  )
  const [haloChroma, setHaloChromaState] = useState<number>(() =>
    getInitialClampedNumber(HALO_CHROMA_STORAGE_KEY, 110),
  )
  const [playerAmbilightMode, setPlayerAmbilightModeState] = useState<PlayerAmbilightMode>(getInitialPlayerAmbilightMode)
  const [haloBreathing, setHaloBreathingState] = useState<boolean>(getInitialHaloBreathing)
  const [detailAmbientShade, setDetailAmbientShadeState] = useState<boolean>(getInitialDetailAmbientShade)
  const [fluidAmbient, setFluidAmbientState] = useState<boolean>(getInitialFluidAmbient)

  const currentAccent = ACCENT_PALETTE.find((a) => a.id === accent) ?? defaultAccent
  const currentHaloPreset =
    HALO_INTENSITY_PRESETS.find((p) => p.id === haloIntensity) || HALO_INTENSITY_PRESETS[2]

  // Synchronize Base Dark/Light Theme on document element
  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.remove('light', 'dark', 'glass', 'glass-light')

    if (theme === 'light') {
      root.classList.add('light')
      root.style.colorScheme = 'light'
    } else {
      root.classList.add('dark')
      root.style.colorScheme = 'dark'
    }

    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {}
    window.dispatchEvent(new CustomEvent('mycinema_theme_changed', { detail: theme }))
  }, [theme])

  // Synchronize Accent & Atmospheric Halo CSS variables on document element
  useLayoutEffect(() => {
    const root = document.documentElement
    applyAccent(root, currentAccent)

    if (!atmosphericStudioEnabled) {
      // Disable atmospheric lighting while keeping the selected app accent.
      root.setAttribute('data-atmospheric-studio', 'disabled')
      root.setAttribute('data-halo-intensity', 'stealth')
      root.setAttribute('data-detail-shade', 'black')


      root.style.setProperty('--c-ambient', theme === 'light' ? '241 243 246' : '8 13 22')
      root.style.setProperty('--c-ambient-hex', theme === 'light' ? '#f1f3f6' : '#080d16')
      root.style.setProperty('--c-ambient-secondary', theme === 'light' ? '241 243 246' : '8 13 22')

      root.style.setProperty('--halo-opacity', '0')
      root.style.setProperty('--halo-diffusion', '1.00')
      root.style.setProperty('--halo-chroma', '1.00')

      try {
        localStorage.setItem(ATMOSPHERIC_STUDIO_STORAGE_KEY, 'false')
        localStorage.setItem(PLAYER_AMBILIGHT_MODE_KEY, playerAmbilightMode)
      } catch {}

      window.dispatchEvent(
        new CustomEvent('mycinema_accent_changed', {
          detail: {
            atmosphericStudioEnabled: false,
            accent,
            haloIntensity: 'stealth',
            haloDiffusion: 100,
            haloChroma: 100,
            playerAmbilightMode,
            haloBreathing: false,
            detailAmbientShade: false,
            fluidAmbient: false,
          },
        }),
      )
      return
    }

    // Atmospheric studio is turned ON:
    root.setAttribute('data-atmospheric-studio', 'enabled')
    const baseOpacity = currentHaloPreset.baseOpacity
    // Final opacity scales with Chroma Vibrancy (e.g. 100% -> 1.0, 250% -> 1.5 multiplier)
    const chromaMultiplier = 0.4 + (haloChroma / 100) * 0.6
    const computedOpacity = Math.min(1.2, baseOpacity * chromaMultiplier)

    // Atmospheric Backlight Ambient Aura (Halo wallpaper wash & preview)
    root.style.setProperty('--c-ambient', currentAccent.rgb)
    root.style.setProperty('--c-ambient-hex', currentAccent.hex)
    root.style.setProperty('--c-ambient-secondary', currentAccent.secondaryRgb)

    root.style.setProperty('--halo-opacity', computedOpacity.toFixed(3))
    root.style.setProperty('--halo-diffusion', (haloDiffusion / 100).toFixed(2))
    root.style.setProperty('--halo-chroma', (haloChroma / 100).toFixed(2))

    root.setAttribute('data-halo-intensity', haloIntensity)
    root.setAttribute('data-detail-shade', 'black')
    root.setAttribute('data-fluid-ambient', fluidAmbient ? 'enabled' : 'disabled')

    try {
      localStorage.setItem(ATMOSPHERIC_STUDIO_STORAGE_KEY, 'true')
      localStorage.setItem(HALO_INTENSITY_STORAGE_KEY, haloIntensity)
      localStorage.setItem(HALO_DIFFUSION_STORAGE_KEY, String(haloDiffusion))
      localStorage.setItem(HALO_CHROMA_STORAGE_KEY, String(haloChroma))
      localStorage.setItem(PLAYER_AMBILIGHT_MODE_KEY, playerAmbilightMode)
      localStorage.setItem(HALO_BREATHING_KEY, String(haloBreathing))
      localStorage.setItem(DETAIL_AMBIENT_SHADE_KEY, String(detailAmbientShade))
      localStorage.setItem(FLUID_AMBIENT_STORAGE_KEY, String(fluidAmbient))
    } catch {}

    window.dispatchEvent(
      new CustomEvent('mycinema_accent_changed', {
        detail: {
          atmosphericStudioEnabled: true,
          accent: currentAccent,
          haloIntensity,
          haloDiffusion,
          haloChroma,
          playerAmbilightMode,
          haloBreathing,
          detailAmbientShade,
          fluidAmbient,
        },
      }),
    )
  }, [
    atmosphericStudioEnabled,
    theme,
    accent,
    currentAccent,
    haloIntensity,
    currentHaloPreset,
    haloDiffusion,
    haloChroma,
    playerAmbilightMode,
    haloBreathing,
    detailAmbientShade,
    fluidAmbient,
  ])

  const setTheme = useCallback((t: AppTheme) => setThemeState(t), [])
  const toggleTheme = useCallback(
    () => setThemeState((t) => (t === 'dark' ? 'light' : 'dark')),
    [],
  )

  const setAtmosphericStudioEnabled = useCallback((enabled: boolean) => setAtmosphericStudioEnabledState(enabled), [])
  const setAccent = useCallback((a: AccentKey) => {
    setAccentState(a)
    try { localStorage.setItem(ACCENT_STORAGE_KEY, a) } catch {}
  }, [])
  const setHaloIntensity = useCallback((h: HaloIntensityKey) => setHaloIntensityState(h), [])
  const setHaloDiffusion = useCallback((d: number) => {
    setHaloDiffusionState(Math.max(50, Math.min(250, Math.round(d))))
  }, [])
  const setHaloChroma = useCallback((c: number) => {
    setHaloChromaState(Math.max(50, Math.min(250, Math.round(c))))
  }, [])

  const setPlayerAmbilightMode = useCallback((m: PlayerAmbilightMode) => setPlayerAmbilightModeState(m), [])
  const setHaloBreathing = useCallback((b: boolean) => setHaloBreathingState(b), [])
  const setDetailAmbientShade = useCallback((enabled: boolean) => setDetailAmbientShadeState(enabled), [])
  const setFluidAmbient = useCallback((enabled: boolean) => setFluidAmbientState(enabled), [])

  // Keep ThemeProvider state synced across Electron windows (e.g., main window & MPV overlay)
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === PLAYER_AMBILIGHT_MODE_KEY && e.newValue) {
        if (e.newValue === 'blackout' || e.newValue === 'bright' || e.newValue === 'dark') {
          setPlayerAmbilightModeState(e.newValue)
        }
      } else if (e.key === ACCENT_STORAGE_KEY && e.newValue) {
        if (ACCENT_PALETTE.some((a) => a.id === e.newValue)) {
          setAccentState(e.newValue as AccentKey)
        }
      } else if (e.key === ATMOSPHERIC_STUDIO_STORAGE_KEY && e.newValue !== null) {
        setAtmosphericStudioEnabledState(e.newValue === 'true')
      } else if (e.key === HALO_INTENSITY_STORAGE_KEY && e.newValue) {
        if (HALO_INTENSITY_PRESETS.some((p) => p.id === e.newValue)) {
          setHaloIntensityState(e.newValue as HaloIntensityKey)
        }
      } else if (e.key === HALO_DIFFUSION_STORAGE_KEY && e.newValue !== null) {
        const parsed = parseInt(e.newValue, 10)
        if (Number.isFinite(parsed)) setHaloDiffusionState(Math.max(50, Math.min(250, parsed)))
      } else if (e.key === HALO_CHROMA_STORAGE_KEY && e.newValue !== null) {
        const parsed = parseInt(e.newValue, 10)
        if (Number.isFinite(parsed)) setHaloChromaState(Math.max(50, Math.min(250, parsed)))
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const resetToDefaults = useCallback(() => {
    setAtmosphericStudioEnabledState(true)
    setAccent(DEFAULT_ACCENT)
    setHaloIntensityState('theater')
    setHaloDiffusionState(250)
    setHaloChromaState(110)
    setPlayerAmbilightModeState('bright')
    setHaloBreathingState(false)
    setDetailAmbientShadeState(true)
    setFluidAmbientState(true)
  }, [setAccent])

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        atmosphericStudioEnabled,
        setAtmosphericStudioEnabled,
        accent,
        setAccent,
        currentAccent,
        haloIntensity,
        setHaloIntensity,
        currentHaloPreset,
        haloDiffusion,
        setHaloDiffusion,
        haloChroma,
        setHaloChroma,
        playerAmbilightMode,
        setPlayerAmbilightMode,
        haloBreathing,
        setHaloBreathing,
        detailAmbientShade,
        setDetailAmbientShade,
        fluidAmbient,
        setFluidAmbient,
        resetToDefaults,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
