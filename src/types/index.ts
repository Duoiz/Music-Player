import type { ThemeLook } from './look'

// ============================================================
// Core Music Types
// ============================================================

export interface Song {
	id: string
	title: string
	artist: string
	thumbnail: string
	duration: number // in seconds
	videoId: string
}

export interface Track {
	id: string
	url: string
	title: string
	artist: string
	artwork: string
	duration: number
	album?: string
	// only known for songs scanned from the phone
	genre?: string
	folder?: string
	size?: number
	filePath?: string
}

export interface SearchResult {
	songs: Song[]
	query: string
	totalResults: number
}

export interface StreamInfo {
	streamUrl: string
	metadata: {
		title: string
		artist: string
		thumbnail: string
		duration: number
	}
}

export interface SpectrumEnvelope {
	fps: number
	bands: number
	duration: number
	totalFrames: number
	envelope: string // Base64 encoded uint8 array
}

export interface DecodedSpectrum {
	fps: number
	bands: number
	duration: number
	totalFrames: number
	data: Uint8Array
}

// ============================================================
// Player Types
// ============================================================

export type RepeatMode = 'off' | 'one' | 'all'

export interface PlayerState {
	currentTrack: Track | null
	queue: Track[]
	isPlaying: boolean
	isLoading: boolean
	position: number
	duration: number
	buffered: number
	volume: number
	repeatMode: RepeatMode
	shuffleEnabled: boolean
}

export interface PlayerActions {
	play: (track?: Track, newQueue?: Track[]) => Promise<void>
	pause: () => Promise<void>
	resume: () => Promise<void>
	next: () => Promise<void>
	previous: () => Promise<void>
	seekTo: (position: number) => Promise<void>
	setVolume: (volume: number) => Promise<void>
	addToQueue: (track: Track) => Promise<void>
	removeFromQueue: (index: number) => Promise<void>
	clearQueue: () => Promise<void>
	setRepeatMode: (mode: RepeatMode) => void
	toggleShuffle: () => void
	setPosition: (position: number) => void
	setDuration: (duration: number) => void
	setProgress?: (position: number, duration: number, buffered: number) => void
	setIsPlaying: (isPlaying: boolean) => void
	setIsLoading: (isLoading: boolean) => void
	setCurrentTrack: (track: Track | null) => void
}

// ============================================================
// Theme Types
// ============================================================

export interface ThemeColors {
	// Background
	backgroundGradient: string[]
	backgroundGradientStart: { x: number; y: number }
	backgroundGradientEnd: { x: number; y: number }

	// Glass / Card
	cardGradient: string[]
	cardBorderColor: string
	cardBorderWidth: number

	// Text
	textPrimary: string
	textSecondary: string
	textMuted: string
	textOnAccent: string

	// Accent
	accentGradient: string[]
	accentPrimary: string
	accentSecondary: string

	// Controls
	controlBackground: string
	controlBackgroundActive: string
	controlIcon: string

	// Progress / Sliders
	progressTrack: string
	progressFillGradient: string[]

	// Tab Bar
	tabBarBackground: string
	tabBarActive: string
	tabBarInactive: string

	// Misc
	shadowColor: string
	divider: string
	overlay: string

	// New optional tokens for Frutiger Aero reference design
	titleBarGradient?: string[]
	glowColor?: string
	innerPanelBackground?: string
	waveformGradient?: string[]
	playButtonGradient?: string[]
	pauseButtonGradient?: string[]
	/** colours the backdrop scenery is painted with */
	sceneColors?: string[]
	/** screen titles and the Now Playing text, which sit on the backdrop */
	headingColor?: string
	headingShadow?: string
}

export interface ThemeShadow {
	color: string
	offset: { width: number; height: number }
	opacity: number
	radius: number
	elevation: number
}

export interface ThemeMetrics {
	borderRadiusLarge: number
	borderRadiusMedium: number
	borderRadiusSmall: number
	blurIntensity: number
	cardPadding: number
	shadowLight: ThemeShadow
	shadowMedium: ThemeShadow
	shadowHeavy: ThemeShadow
	shadowAccent: ThemeShadow
}

export interface ThemeTypography {
	titleSize: number
	titleWeight: '400' | '500' | '600' | '700' | '800' | '900'
	bodySize: number
	bodyWeight: '400' | '500' | '600' | '700'
	captionSize: number
	captionWeight: '400' | '500' | '600' | '700'
	fontFamily?: string
	textShadowColor?: string
	textShadowOffset?: { width: number; height: number }
	textShadowRadius?: number
}

export interface ThemeAudioReactivityConfig {
	enabled: boolean
	intensity: 'subtle' | 'dynamic' | 'rave'
	target: 'side-pulse' | 'glow' | 'scale' | 'wobble'
}

export interface ThemeWidgetsConfig {
	volumeControl: 'slider' | 'rotary-knob' | 'steampunk-cog' | 'minimal-pill'
	artworkDisplay: 'glass-cylinder' | 'vinyl' | 'floating-card'
	playButton: 'glossy-orb' | 'neumorphic-convex' | 'tactile-toggle'
	audioReactivity?: ThemeAudioReactivityConfig
}

export interface ThemeForkLineage {
	id: string
	name: string
	author: string
}

/** Optics of the refracting glass used by Liquid Glass themes. */
export interface LiquidGlassConfig {
	ior: number // refractive index; 1 disables bending
	depth: number // glass thickness in points
	bevel: number // width of the curved rim in points
	dispersion: number // colour fringing
	blur: number // frost applied to the wallpaper behind the flat middle
	tint: number // white mixed into the glass, 0-0.7
}

export interface ThemeStyle {
	liquidGlass?: LiquidGlassConfig
	id: string
	name: string
	description: string
	author: string
	preview: string // preview image URL or asset
	isPremium: boolean
	colors: ThemeColors
	metrics: ThemeMetrics
	typography: ThemeTypography
	// Special rendering flags
	useBlur: boolean // whether to use BlurView
	useInnerShadows: boolean // for neomorphism
	useTextures: boolean // for skeuomorphism
	isCustom?: boolean
	createdAt?: number
	/** version of the saved skin format (see utils/themeSchema) */
	schemaVersion?: number
	/** the built-in theme this skin started from; "Reset" returns to it */
	baseThemeId?: string
	look?: ThemeLook
	// Componentized Widgets & Generative Audio
	widgets?: ThemeWidgetsConfig
	// Remix & Attribution Chain
	forkedFrom?: ThemeForkLineage
	// Discovery & Curation
	isFeatured?: boolean
	badge?: string
	remixCount?: number
	downloadsCount?: number
}


// ============================================================
// EQ Types
// ============================================================

export type VisualizerMode = 'radial' | 'circle' | 'linear-upper' | 'linear-full'

export type BeatPulseType =
	// Skia 4-Mode Spectrum Visualizer Modes
	| 'radial'
	| 'circle'
	| 'linear-upper'
	| 'linear-full'
	// Original primary types
	| 'acoustic-shockwave'
	| 'perimeter-spectrum'
	| 'radial-burst'
	| 'neon-blades'
	| 'side-flanks'
	| 'spectrum-pillars'
	| 'shockwave-arcs'
	| 'laser-beams'
	| 'ambient-breath'
	| 'off'
	// Backward-compatible aliases
	| 'monstercat-shockwave'
	| 'monstercat-bars'
	| 'ncs-circle'
	| 'ncs-edge-bars'
	| 'monstercat-blades'
	| 'ncs-shockwave'
	| 'hellcat-blades'
	| 'hellcat-flanks'

export type BeatPulseColor =
	// Original primary palettes
	| 'cyber-violet'
	| 'electric-cyan'
	| 'crimson-drive'
	| 'acid-lime'
	| 'solar-amber'
	| 'solar-gold'
	| 'theme-accent'
	| 'album-art'
	// Backward-compatible aliases
	| 'monstercat-purple'
	| 'monstercat-cyan'
	| 'monstercat-red'
	| 'monstercat-green'
	| 'monstercat-orange'
	| 'hellcat-red'

export type BeatPulseIntensity = 'chill' | 'dynamic' | 'beast' | 'overdrive' | 'hellcat'

export type BeatPulseTrigger = 'sub-bass' | 'mid-punch' | 'full-range'

export interface BeatPulseConfig {
	enabled: boolean
	type: BeatPulseType
	colorMode: BeatPulseColor
	customColor?: string
	intensity: BeatPulseIntensity
	trigger: BeatPulseTrigger
	visualizerMode?: VisualizerMode
	sizeScale?: number
	barCount?: number
}

export interface EQBand {
	frequency: number // Hz
	gain: number // dB, typically -12 to +12
	label: string // e.g. "60Hz", "230Hz"
}

export interface EQPreset {
	id: string
	name: string
	icon: string
	bands: number[] // gain values for each band
}

export interface EQState {
	bands: EQBand[]
	activePreset: string
	isEnabled: boolean
	customBands: number[]
	beatPulse: BeatPulseConfig
}

export interface EQActions {
	setBandGain: (index: number, gain: number) => void
	applyPreset: (presetId: string) => void
	resetEQ: () => void
	toggleEQ: () => void
	setCustomBands: (bands: number[]) => void
	setBeatPulseConfig: (config: Partial<BeatPulseConfig>) => void
}

// ============================================================
// Theme Store Types
// ============================================================

export interface ThemeStoreState {
	activeThemeId: string
	isPremiumUser: boolean
	unlockedPremiumThemes: string[]
	availableThemes: ThemeStyle[]
}

export interface ThemeStoreActions {
	setTheme: (themeId: string) => void
	unlockPremium: () => void
	unlockTheme: (themeId: string) => void
	getActiveTheme: () => ThemeStyle
}

// ============================================================
// API Types
// ============================================================

export interface APIConfig {
	baseUrl: string
	timeout: number
}

/** A theme after validation: nothing optional that the UI depends on. */
export type ResolvedTheme = ThemeStyle & {
	look: ThemeLook
	widgets: ThemeWidgetsConfig & { audioReactivity: ThemeAudioReactivityConfig }
}

export * from './look'
export * from './playlistGenerator'
export * from './layout'
export * from './vibe'

