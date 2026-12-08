/**
 * A layered skin as an app theme: its kit (lettering, accent, card and bar
 * materials) and its background decide how every other screen is drawn. Pure.
 */
import type { CanvasLayer, CanvasSkin, SkinKit } from '../canvas/types'
import type { ResolvedTheme, ThemeStyle } from '../types'
import type { ThemeMaterial } from '../types/look'
import { composite, luminance, mix, pushContrast, readableOn, withAlpha } from './color'
import { fixReadability } from './themeEditor'
import { cloneTheme, findBuiltIn, normalizeTheme } from './themeSchema'

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i
const hex = (value: unknown, fallback: string) =>
	typeof value === 'string' && HEX.test(value)
		? value.length === 4
			? `#${[...value.slice(1)].map((c) => c + c).join('')}`
			: value
		: fallback
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/**
 * The skin's own kit, or one worked out from its background and play button for
 * a skin made from scratch.
 */
export function kitOf(skin: CanvasSkin): SkinKit {
	if (skin.kit) return skin.kit
	const base = hex(skin.bg.c1, '#1d2639')
	const ink = readableOn(base) === '#FFFFFF' ? '#ffffff' : '#101218'
	const play = skin.layers.find((l) => l.action === 'play')
	const meter = skin.layers.find((l) => l.type === 'meter')
	const accent = hex(play?.c1 ?? meter?.m1, '#38e1ff')
	const surface = (amount: number): Partial<CanvasLayer> => ({
		mat: 'gradient',
		angle: 90,
		c1: mix(base, ink, amount),
		c2: hex(skin.bg.c2, base),
		corner: 14,
	})
	return { font: 'Roboto', ink, ink2: mix(ink, base, 0.25), accent, card: surface(0.14), bar: surface(0.08) }
}

/** the colours each painted surface turned out to be, top to bottom */
export interface SurfaceColors {
	card: [string, string, string]
	bar: [string, string, string]
	background: [string, string, string]
}

/** what to show before the surfaces are painted, or if they can't be */
export function plainColors(skin: CanvasSkin): SurfaceColors {
	const kit = kitOf(skin)
	const three = (layer: Partial<CanvasLayer>, fallback: string): [string, string, string] => {
		const a = hex(layer.c1, fallback)
		const b = hex(layer.c2, a)
		return [a, mix(a, b, 0.5), b]
	}
	return {
		card: three(kit.card, '#1d2639'),
		bar: three(kit.bar, '#131a2c'),
		background: three(skin.bg, '#0a0f1d'),
	}
}

/** how the classic parts (sliders, buttons, tab marker) should feel on this material */
function lookFor(layer: Partial<CanvasLayer>): ThemeMaterial {
	switch (layer.mat) {
		case 'brass':
			return 'brass'
		case 'wood':
		case 'brushed':
		case 'chrome':
		case 'stone':
		case 'leather':
		case 'carbon':
		case 'hazard':
			return 'metal'
		case 'crt':
		case 'grid':
		case 'stars':
			return 'neon'
		default:
			return 'frost'
	}
}

export function themeFromSkin(skin: CanvasSkin, ref: string, colors: SurfaceColors): ResolvedTheme {
	const kit = kitOf(skin)
	const ink = hex(kit.ink, '#ffffff')
	const ink2 = hex(kit.ink2, ink)
	// the accent also letters the playing song and the open tab, so it has to show on both
	const accent = pushContrast(hex(kit.accent, '#38e1ff'), [colors.card[1], colors.bar[1]], 3)
	const second = mix(accent, '#FFFFFF', 0.3)
	const dark = luminance(ink) > 0.35
	const material = lookFor(kit.card)
	const corner = typeof kit.card.corner === 'number' ? kit.card.corner : 14
	const radius = clamp(corner, 4, 30)
	const outline = kit.card.strokeW ? hex(kit.card.strokeC, ink) : withAlpha(ink, 0.18)
	const glow = kit.card.glow ?? 0

	const theme = cloneTheme(
		normalizeTheme(findBuiltIn(dark ? 'midnight-aero' : 'frutiger-aero') as ThemeStyle)
	)
	theme.id = `skin-${ref.replace(/[^a-z0-9-]/gi, '-')}`
	theme.name = skin.name
	theme.baseThemeId = undefined
	theme.liquidGlass = undefined
	theme.isPremium = false
	theme.isCustom = true
	theme.useBlur = false
	theme.useInnerShadows = false
	theme.useTextures = false
	theme.look = {
		...theme.look,
		material,
		backdrop: { scene: 'none', intensity: 0, motion: false, albumTint: false },
		surface: { sheen: 0, glow: clamp(glow, 0, 1) },
		slider: { thickness: 6, thumbSize: 18, thumb: glow > 0 ? 'jewel' : 'dot' },
		buttons: { ...theme.look.buttons, shape: corner >= 18 ? 'circle' : 'squircle' },
		heading: { casing: 'none', spacing: 0 },
		tabBar: { indicator: material === 'neon' ? 'glow' : 'pill' },
	}
	const [top, middle, bottom] = colors.background
	Object.assign(theme.colors, {
		backgroundGradient: [top, middle, bottom],
		backgroundGradientStart: { x: 0, y: 0 },
		backgroundGradientEnd: { x: 0, y: 1 },
		cardGradient: [colors.card[0], colors.card[2]],
		cardBorderColor: outline,
		cardBorderWidth: clamp(kit.card.strokeW ?? 1, 1, 3),
		textPrimary: ink,
		textSecondary: ink2,
		textMuted: ink2,
		textOnAccent: readableOn(accent),
		accentGradient: [accent, second],
		accentPrimary: accent,
		accentSecondary: second,
		playButtonGradient: [accent, second],
		pauseButtonGradient: [accent, second],
		controlBackground: withAlpha(dark ? '#000000' : '#FFFFFF', 0.32),
		controlBackgroundActive: withAlpha(accent, 0.28),
		controlIcon: ink,
		innerPanelBackground: composite(withAlpha('#000000', dark ? 0.35 : 0.08), colors.card[1]),
		progressTrack: withAlpha(ink, 0.2),
		progressFillGradient: [accent, second],
		tabBarBackground: colors.bar[1],
		tabBarActive: accent,
		tabBarInactive: ink2,
		shadowColor: 'rgba(0, 0, 0, 0.45)',
		divider: withAlpha(ink, 0.1),
		overlay: 'rgba(0, 0, 0, 0.55)',
		sceneColors: [accent, second, colors.card[0], ink],
		headingColor: ink,
		headingShadow: dark ? 'rgba(0, 0, 0, 0.6)' : 'rgba(255, 255, 255, 0.5)',
	})
	theme.metrics = {
		...theme.metrics,
		borderRadiusLarge: radius,
		borderRadiusMedium: Math.max(4, Math.round(radius * 0.75)),
		borderRadiusSmall: Math.max(2, Math.round(radius * 0.5)),
	}
	theme.typography = {
		...theme.typography,
		fontFamily: undefined,
		textShadowColor: dark ? 'rgba(0, 0, 0, 0.55)' : undefined,
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 2,
	}
	// anything still hard to see against what was painted is adjusted, keeping its hue
	return fixReadability(theme)
}
