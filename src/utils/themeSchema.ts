/**
 * The one gate every theme passes through: built-ins, saved skins, imported
 * codes and shared vibes. Whatever comes in, what comes out can be drawn:
 * missing or broken values are filled from the theme it was based on and every
 * number is kept inside the range the app supports.
 */
import {
	BUTTON_SHAPES,
	HEADING_CASES,
	MATERIALS,
	NEIGHBOR_MODES,
	SCENES,
	TAB_INDICATORS,
	THUMB_STYLES,
} from '../types/look'
import type {
	LiquidGlassConfig,
	ResolvedTheme,
	ThemeColors,
	ThemeLook,
	ThemeMaterial,
	ThemeShadow,
	ThemeStyle,
	ThemeTypography,
	ThemeWidgetsConfig,
} from '../types'
import { allThemes, DEFAULT_THEME_ID } from '../themes'
import { parseRgba, toHex, withAlpha, mix } from './color'

export const SCHEMA_VERSION = 2

export const MAX_GRADIENT_STOPS = 6

/** `undefined` is the phone's own font. */
export const FONT_OPTIONS: { id: string | undefined; label: string }[] = [
	{ id: undefined, label: 'System' },
	{ id: 'Rajdhani_600SemiBold', label: 'Rajdhani' },
	{ id: 'Rajdhani_700Bold', label: 'Rajdhani Bold' },
	{ id: 'Orbitron_400Regular', label: 'Orbitron Light' },
	{ id: 'Orbitron_600SemiBold', label: 'Orbitron' },
	{ id: 'sans-serif-condensed', label: 'Condensed' },
	{ id: 'sans-serif-light', label: 'Thin' },
	{ id: 'serif', label: 'Serif' },
	{ id: 'monospace', label: 'Mono' },
]

export const WIDGET_OPTIONS = {
	volumeControl: ['slider', 'minimal-pill', 'rotary-knob', 'steampunk-cog'],
	artworkDisplay: ['glass-cylinder', 'vinyl', 'floating-card'],
	playButton: ['glossy-orb', 'neumorphic-convex', 'tactile-toggle'],
	reactivityTarget: ['glow', 'scale', 'wobble', 'side-pulse'],
	reactivityIntensity: ['subtle', 'dynamic', 'rave'],
} as const

/** Allowed ranges, shared with the Studio's sliders. */
export const LIMITS = {
	borderRadiusLarge: [0, 40],
	borderRadiusMedium: [0, 32],
	borderRadiusSmall: [0, 24],
	blurIntensity: [0, 100],
	cardPadding: [6, 32],
	cardBorderWidth: [0, 4],
	shadowDepth: [0, 18],
	titleSize: [14, 34],
	bodySize: [11, 19],
	captionSize: [9, 15],
	textShadowRadius: [0, 12],
	intensity: [0, 1],
	sheen: [0, 1],
	glow: [0, 1],
	thickness: [2, 16],
	thumbSize: [10, 28],
	playSize: [60, 96],
	spacing: [-1, 4],
	cardScale: [0.8, 1.2],
	spread: [24, 70],
	cardOpacity: [0.2, 1],
	ior: [1, 2.4],
	depth: [0, 64],
	bevel: [1, 44],
	dispersion: [0, 0.1],
	blur: [0, 24],
	tint: [0, 0.7],
} as const satisfies Record<string, readonly [number, number]>

export type LimitKey = keyof typeof LIMITS

export const DEFAULT_GLASS: LiquidGlassConfig = {
	ior: 1.5,
	depth: 40,
	bevel: 30,
	dispersion: 0.03,
	blur: 8,
	tint: 0.4,
}

type Loose = Record<string, unknown>

const obj = (v: unknown): Loose => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Loose) : {})

function num(v: unknown, key: LimitKey, fallback: number): number {
	const [min, max] = LIMITS[key]
	const value = typeof v === 'number' && Number.isFinite(v) ? v : fallback
	return Math.min(max, Math.max(min, value))
}

const between = (v: unknown, min: number, max: number, fallback: number) =>
	typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback

const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
	list.includes(v as T) ? (v as T) : fallback

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)

const text = (v: unknown, max: number, fallback: string) =>
	typeof v === 'string' && v.trim() ? v.slice(0, max) : fallback

const color = (v: unknown, fallback: string): string => {
	const parsed = parseRgba(v)
	// a string that parses is kept exactly as written
	return parsed ? (v as string).trim() : fallback
}

const solid = (v: unknown, fallback: string): string => {
	const parsed = parseRgba(v)
	if (parsed) return toHex(parsed)
	const fb = parseRgba(fallback)
	return fb ? toHex(fb) : '#808080'
}

function gradient(v: unknown, fallback: string[]): string[] {
	const list = Array.isArray(v) ? v.filter((c) => parseRgba(c)).map((c) => (c as string).trim()) : []
	if (list.length >= 2) return list.slice(0, MAX_GRADIENT_STOPS)
	if (list.length === 1) return [list[0], list[0]]
	return fallback.slice()
}

function point(v: unknown, fallback: { x: number; y: number }) {
	const p = obj(v)
	return { x: between(p.x, -1, 2, fallback.x), y: between(p.y, -1, 2, fallback.y) }
}

function shadow(v: unknown, fallback: ThemeShadow): ThemeShadow {
	const s = obj(v)
	const o = obj(s.offset)
	return {
		color: color(s.color, fallback.color),
		offset: {
			width: between(o.width, -40, 40, fallback.offset.width),
			height: between(o.height, -40, 40, fallback.offset.height),
		},
		opacity: between(s.opacity, 0, 1, fallback.opacity),
		radius: between(s.radius, 0, 64, fallback.radius),
		elevation: between(s.elevation, 0, 24, fallback.elevation),
	}
}

export function findBuiltIn(id: unknown): ThemeStyle | undefined {
	return allThemes.find((t) => t.id === id)
}

const defaultBase = () => findBuiltIn(DEFAULT_THEME_ID) as ThemeStyle

const sameList = (a: unknown, b: string[]) =>
	Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i])

/** True when something looks enough like a theme to be worth repairing. */
export function isThemeShaped(input: unknown): boolean {
	const t = obj(input)
	const c = obj(t.colors)
	return typeof t.name === 'string' && Array.isArray(c.backgroundGradient)
}

/** The material a skin saved before looks existed was effectively drawn with. */
function legacyMaterial(t: Loose): ThemeMaterial {
	if (t.liquidGlass) return 'liquid'
	if (t.useBlur === false && t.useInnerShadows === true) return 'soft'
	if (t.useBlur === false && t.useTextures === true) return 'metal'
	return 'frost'
}

const PLAIN_LOOK: ThemeLook = {
	material: 'frost',
	backdrop: { scene: 'none', intensity: 0.7, motion: false, albumTint: true },
	surface: { sheen: 0.2, glow: 0 },
	slider: { thickness: 8, thumbSize: 16, thumb: 'dot' },
	buttons: { shape: 'circle', playSize: 74 },
	heading: { casing: 'none', spacing: 0 },
	tabBar: { indicator: 'pill' },
	carousel: { cardScale: 1, spread: 38, neighbors: 'on-drag', cardOpacity: 0.85 },
}

function look(v: unknown, fallback: ThemeLook): ThemeLook {
	const l = obj(v)
	const backdrop = obj(l.backdrop)
	const surface = obj(l.surface)
	const slider = obj(l.slider)
	const buttons = obj(l.buttons)
	const heading = obj(l.heading)
	const tabBar = obj(l.tabBar)
	const carousel = obj(l.carousel)
	return {
		material: oneOf(l.material, MATERIALS, fallback.material),
		backdrop: {
			scene: oneOf(backdrop.scene, SCENES, fallback.backdrop.scene),
			intensity: num(backdrop.intensity, 'intensity', fallback.backdrop.intensity),
			motion: bool(backdrop.motion, fallback.backdrop.motion),
			albumTint: bool(backdrop.albumTint, fallback.backdrop.albumTint),
		},
		surface: {
			sheen: num(surface.sheen, 'sheen', fallback.surface.sheen),
			glow: num(surface.glow, 'glow', fallback.surface.glow),
		},
		slider: {
			thickness: num(slider.thickness, 'thickness', fallback.slider.thickness),
			thumbSize: num(slider.thumbSize, 'thumbSize', fallback.slider.thumbSize),
			thumb: oneOf(slider.thumb, THUMB_STYLES, fallback.slider.thumb),
		},
		buttons: {
			shape: oneOf(buttons.shape, BUTTON_SHAPES, fallback.buttons.shape),
			playSize: num(buttons.playSize, 'playSize', fallback.buttons.playSize),
		},
		heading: {
			casing: oneOf(heading.casing, HEADING_CASES, fallback.heading.casing),
			spacing: num(heading.spacing, 'spacing', fallback.heading.spacing),
		},
		tabBar: { indicator: oneOf(tabBar.indicator, TAB_INDICATORS, fallback.tabBar.indicator) },
		carousel: {
			cardScale: num(carousel.cardScale, 'cardScale', fallback.carousel.cardScale),
			spread: num(carousel.spread, 'spread', fallback.carousel.spread),
			neighbors: oneOf(carousel.neighbors, NEIGHBOR_MODES, fallback.carousel.neighbors),
			cardOpacity: num(carousel.cardOpacity, 'cardOpacity', fallback.carousel.cardOpacity),
		},
	}
}

function colors(v: unknown, base: ThemeColors, own: boolean): ThemeColors {
	const c = obj(v)
	const accentPrimary = solid(c.accentPrimary, base.accentPrimary)
	const accentSecondary = solid(c.accentSecondary, own ? base.accentSecondary : accentPrimary)
	const accentGradient = gradient(c.accentGradient, own ? base.accentGradient : [accentPrimary, accentSecondary])
	const textPrimary = color(c.textPrimary, base.textPrimary)
	const cardGradient = gradient(c.cardGradient, base.cardGradient)
	// optional tokens follow the skin's own colours, never the base theme's
	const inherit = <K extends keyof ThemeColors>(key: K): ThemeColors[K] | undefined =>
		own ? base[key] : undefined

	return {
		backgroundGradient: gradient(c.backgroundGradient, base.backgroundGradient),
		backgroundGradientStart: point(c.backgroundGradientStart, base.backgroundGradientStart),
		backgroundGradientEnd: point(c.backgroundGradientEnd, base.backgroundGradientEnd),
		cardGradient,
		cardBorderColor: color(c.cardBorderColor, base.cardBorderColor),
		cardBorderWidth: num(c.cardBorderWidth, 'cardBorderWidth', base.cardBorderWidth),
		textPrimary,
		textSecondary: color(c.textSecondary, base.textSecondary),
		textMuted: color(c.textMuted, base.textMuted),
		textOnAccent: color(c.textOnAccent, base.textOnAccent),
		accentGradient,
		accentPrimary,
		accentSecondary,
		controlBackground: color(c.controlBackground, base.controlBackground),
		controlBackgroundActive: color(c.controlBackgroundActive, base.controlBackgroundActive),
		controlIcon: color(c.controlIcon, base.controlIcon),
		progressTrack: color(c.progressTrack, base.progressTrack),
		progressFillGradient: gradient(c.progressFillGradient, accentGradient),
		tabBarBackground: color(c.tabBarBackground, base.tabBarBackground),
		tabBarActive: color(c.tabBarActive, base.tabBarActive),
		tabBarInactive: color(c.tabBarInactive, base.tabBarInactive),
		shadowColor: color(c.shadowColor, base.shadowColor),
		divider: color(c.divider, base.divider),
		overlay: color(c.overlay, base.overlay),
		titleBarGradient: gradient(c.titleBarGradient, inherit('titleBarGradient') ?? cardGradient),
		glowColor: color(c.glowColor, inherit('glowColor') ?? withAlpha(accentPrimary, 0.5)),
		innerPanelBackground: color(
			c.innerPanelBackground,
			inherit('innerPanelBackground') ?? withAlpha(mix(accentPrimary, '#000000', 0.75), 0.55)
		),
		waveformGradient: gradient(c.waveformGradient, inherit('waveformGradient') ?? accentGradient),
		playButtonGradient: gradient(c.playButtonGradient, inherit('playButtonGradient') ?? accentGradient),
		pauseButtonGradient: gradient(c.pauseButtonGradient, inherit('pauseButtonGradient') ?? accentGradient),
		sceneColors: gradient(
			c.sceneColors,
			inherit('sceneColors') ?? [
				accentPrimary,
				accentSecondary,
				mix(accentPrimary, '#FFFFFF', 0.45),
				mix(accentSecondary, '#000000', 0.25),
			]
		),
		headingColor: color(c.headingColor, inherit('headingColor') ?? textPrimary),
		headingShadow: color(c.headingShadow, inherit('headingShadow') ?? 'transparent'),
	}
}

function typography(v: unknown, base: ThemeTypography, own: boolean): ThemeTypography {
	const t = obj(v)
	const requested = own && t.fontFamily === undefined ? base.fontFamily : t.fontFamily
	const known = FONT_OPTIONS.some((f) => f.id !== undefined && f.id === requested)
	const offset = obj(t.textShadowOffset)
	const shadowColor = parseRgba(t.textShadowColor) ? (t.textShadowColor as string) : undefined
	return {
		fontFamily: known ? (requested as string) : undefined,
		titleSize: num(t.titleSize, 'titleSize', base.titleSize),
		titleWeight: oneOf(t.titleWeight, ['400', '500', '600', '700', '800', '900'], base.titleWeight),
		bodySize: num(t.bodySize, 'bodySize', base.bodySize),
		bodyWeight: oneOf(t.bodyWeight, ['400', '500', '600', '700'], base.bodyWeight),
		captionSize: num(t.captionSize, 'captionSize', base.captionSize),
		captionWeight: oneOf(t.captionWeight, ['400', '500', '600', '700'], base.captionWeight),
		...(shadowColor
			? {
					textShadowColor: shadowColor,
					textShadowOffset: {
						width: between(offset.width, -8, 8, 0),
						height: between(offset.height, -8, 8, 1),
					},
					textShadowRadius: num(t.textShadowRadius, 'textShadowRadius', 2),
				}
			: {}),
	}
}

function widgets(v: unknown, base: ThemeWidgetsConfig | undefined): ResolvedTheme['widgets'] {
	const w = obj(v)
	const r = obj(w.audioReactivity)
	const hasReactivity = typeof w.audioReactivity === 'object' && w.audioReactivity !== null
	return {
		volumeControl: oneOf(w.volumeControl, WIDGET_OPTIONS.volumeControl, base?.volumeControl ?? 'slider'),
		artworkDisplay: oneOf(w.artworkDisplay, WIDGET_OPTIONS.artworkDisplay, base?.artworkDisplay ?? 'floating-card'),
		playButton: oneOf(w.playButton, WIDGET_OPTIONS.playButton, base?.playButton ?? 'glossy-orb'),
		audioReactivity: {
			enabled: bool(r.enabled, hasReactivity ? false : base?.audioReactivity?.enabled ?? false),
			intensity: oneOf(r.intensity, WIDGET_OPTIONS.reactivityIntensity, base?.audioReactivity?.intensity ?? 'dynamic'),
			target: oneOf(r.target, WIDGET_OPTIONS.reactivityTarget, base?.audioReactivity?.target ?? 'glow'),
		},
	}
}

function glass(v: unknown, fallback: LiquidGlassConfig): LiquidGlassConfig {
	const g = obj(v)
	return {
		ior: num(g.ior, 'ior', fallback.ior),
		depth: num(g.depth, 'depth', fallback.depth),
		bevel: num(g.bevel, 'bevel', fallback.bevel),
		dispersion: num(g.dispersion, 'dispersion', fallback.dispersion),
		blur: num(g.blur, 'blur', fallback.blur),
		tint: num(g.tint, 'tint', fallback.tint),
	}
}

/** Returns a complete, drawable copy of any theme. Never throws. */
export function normalizeTheme(input: unknown): ResolvedTheme {
	const t = obj(input)
	const id = text(t.id, 80, 'custom-theme')
	const builtIn = findBuiltIn(id)
	const fork = obj(t.forkedFrom)
	const parent = builtIn ?? findBuiltIn(t.baseThemeId) ?? findBuiltIn(fork.id)
	const base = parent ?? defaultBase()
	const baseColors = obj(t.colors).backgroundGradient

	// skins saved before looks existed: copies of a built-in keep its style,
	// skins made in the old studio keep the plain style they were drawn with
	const hasLook = typeof t.look === 'object' && t.look !== null
	const copyOfParent = !!parent && sameList(baseColors, parent.colors.backgroundGradient)
	const own = !!builtIn || copyOfParent || (hasLook && !!parent)
	const lookFallback: ThemeLook =
		builtIn?.look ??
		(copyOfParent && parent?.look
			? parent.look
			: hasLook
				? parent?.look ?? PLAIN_LOOK
				: { ...PLAIN_LOOK, material: legacyMaterial(t) })
	const resolvedLook = look(t.look, lookFallback)
	const material = resolvedLook.material

	const m = obj(t.metrics)
	const bm = base.metrics
	const forked = typeof fork.name === 'string' && fork.name.trim()
	const badge = typeof t.badge === 'string' && t.badge.trim() ? t.badge.slice(0, 30) : undefined

	return {
		id,
		name: text(t.name, 60, 'Custom Skin'),
		description: typeof t.description === 'string' ? t.description.slice(0, 200) : '',
		author: text(t.author, 40, 'Unknown'),
		preview: '',
		isPremium: builtIn ? builtIn.isPremium : false,
		isCustom: !builtIn,
		createdAt: typeof t.createdAt === 'number' && Number.isFinite(t.createdAt) ? t.createdAt : undefined,
		schemaVersion: SCHEMA_VERSION,
		baseThemeId: parent?.id,
		isFeatured: builtIn?.isFeatured,
		badge: builtIn ? builtIn.badge : badge,
		remixCount: builtIn?.remixCount,
		downloadsCount: builtIn?.downloadsCount,
		forkedFrom: forked
			? {
					id: text(fork.id, 80, ''),
					name: (fork.name as string).slice(0, 60),
					author: text(fork.author, 40, 'Unknown'),
				}
			: undefined,
		useBlur: material === 'gloss' || material === 'frost' || material === 'liquid' || material === 'neon',
		useInnerShadows: material === 'soft',
		useTextures: material === 'metal' || material === 'brass',
		look: resolvedLook,
		liquidGlass: material === 'liquid' ? glass(t.liquidGlass, base.liquidGlass ?? DEFAULT_GLASS) : undefined,
		colors: colors(t.colors, base.colors, own),
		metrics: {
			borderRadiusLarge: num(m.borderRadiusLarge, 'borderRadiusLarge', bm.borderRadiusLarge),
			borderRadiusMedium: num(m.borderRadiusMedium, 'borderRadiusMedium', bm.borderRadiusMedium),
			borderRadiusSmall: num(m.borderRadiusSmall, 'borderRadiusSmall', bm.borderRadiusSmall),
			blurIntensity: num(m.blurIntensity, 'blurIntensity', bm.blurIntensity),
			cardPadding: num(m.cardPadding, 'cardPadding', bm.cardPadding),
			shadowLight: shadow(m.shadowLight, bm.shadowLight),
			shadowMedium: shadow(m.shadowMedium, bm.shadowMedium),
			shadowHeavy: shadow(m.shadowHeavy, bm.shadowHeavy),
			shadowAccent: shadow(m.shadowAccent, bm.shadowAccent),
		},
		typography: typography(t.typography, base.typography, !!builtIn),
		widgets: widgets(t.widgets, parent?.widgets),
	}
}

/** A deep copy that is safe to edit. */
export function cloneTheme<T extends ThemeStyle>(theme: T): T {
	return JSON.parse(JSON.stringify(theme)) as T
}

/** Applies an edit to a copy and validates the result, so a bad edit can't stick. */
export function editTheme(theme: ThemeStyle, change: (draft: ResolvedTheme) => void): ResolvedTheme {
	const draft = cloneTheme(normalizeTheme(theme))
	change(draft)
	return normalizeTheme(draft)
}
