/**
 * The Studio's bigger edits: readability checks, one-tap palettes, random
 * looks and section resets. Pure, so each can be tested on its own.
 */
import type { BackdropScene, ResolvedTheme, ThemeMaterial, ThemeStyle } from '../types'
import { composite, hsv, mix, parseRgba, pushContrast, contrastRatio, rgbToHsv, withAlpha, readableOn } from './color'
import { cloneTheme, editTheme, findBuiltIn, normalizeTheme } from './themeSchema'

// ------------------------------------------------------------------
// Readability
// ------------------------------------------------------------------

const average = (list: string[]) =>
	list.reduce((acc, c, i) => mix(acc, c, 1 / (i + 1)), list[0])

/** The opaque colours the screen background can show. */
export function backdropSamples(theme: ResolvedTheme): string[] {
	if (theme.liquidGlass) {
		const base = composite(theme.colors.backgroundGradient[0], '#FFFFFF')
		// the wallpaper is the base colour with large soft blobs of scenery colour on it
		return [base, ...(theme.colors.sceneColors ?? []).slice(0, 4).map((c) => composite(withAlpha(c, 0.7), base))]
	}
	return theme.colors.backgroundGradient.map((c) => composite(c, '#808080'))
}

/** The opaque colours the inside of a card can show. */
export function cardSamples(theme: ResolvedTheme): string[] {
	const backdrop = backdropSamples(theme)
	if (theme.liquidGlass) {
		const white = withAlpha('#FFFFFF', Math.min(0.85, theme.liquidGlass.tint))
		return backdrop.map((c) => composite(white, c))
	}
	const card = average(theme.colors.cardGradient)
	return backdrop.map((c) => composite(card, c))
}

type TextToken =
	| 'headingColor'
	| 'textPrimary'
	| 'textSecondary'
	| 'textMuted'
	| 'controlIcon'
	| 'textOnAccent'
	| 'tabBarActive'
	| 'tabBarInactive'

interface Check {
	token: TextToken
	label: string
	min: number
	backgrounds: (t: ResolvedTheme) => string[]
}

const tabSamples = (t: ResolvedTheme) =>
	backdropSamples(t).map((c) =>
		composite(t.liquidGlass ? withAlpha('#FFFFFF', 0.6) : t.colors.tabBarBackground, c)
	)

const CHECKS: Check[] = [
	{ token: 'headingColor', label: 'Titles on the background', min: 1.8, backgrounds: backdropSamples },
	{ token: 'textPrimary', label: 'Main text on cards', min: 4.5, backgrounds: cardSamples },
	{ token: 'textSecondary', label: 'Secondary text on cards', min: 3, backgrounds: cardSamples },
	{ token: 'textMuted', label: 'Muted text on cards', min: 2.2, backgrounds: cardSamples },
	{
		token: 'controlIcon',
		label: 'Icons on buttons',
		min: 3,
		backgrounds: (t) => cardSamples(t).map((c) => composite(t.colors.controlBackground, c)),
	},
	{
		token: 'textOnAccent',
		label: 'Icons on the accent colour',
		min: 1.8,
		backgrounds: (t) =>
			(t.look.material === 'gloss'
				? [...(t.colors.playButtonGradient ?? []), ...(t.colors.pauseButtonGradient ?? [])]
				: t.colors.accentGradient
			).map((c) => composite(c, '#808080')),
	},
	{ token: 'tabBarActive', label: 'Selected tab', min: 2.4, backgrounds: tabSamples },
	{ token: 'tabBarInactive', label: 'Other tabs', min: 2, backgrounds: tabSamples },
]

export interface ReadabilityIssue {
	token: TextToken
	label: string
	ratio: number
	min: number
}

/** Text and icons that would be hard to see. */
export function readabilityIssues(input: ThemeStyle): ReadabilityIssue[] {
	const theme = normalizeTheme(input)
	const issues: ReadabilityIssue[] = []
	for (const check of CHECKS) {
		const color = theme.colors[check.token] as string
		const backgrounds = check.backgrounds(theme)
		if (backgrounds.length === 0) continue
		// judge by the average case, so one bright scenery spot doesn't fail a theme
		const ratios = backgrounds.map((bg) => contrastRatio(composite(color, bg), bg))
		const ratio = ratios.reduce((a, b) => a + b, 0) / ratios.length
		if (ratio < check.min) issues.push({ token: check.token, label: check.label, ratio, min: check.min })
	}
	return issues
}

/** Adjusts only the colours that fail, keeping their hue where possible. */
export function fixReadability(input: ThemeStyle): ResolvedTheme {
	return editTheme(input, (draft) => {
		// card and tab colours don't depend on text colours, so one pass is enough
		for (const issue of readabilityIssues(draft)) {
			const check = CHECKS.find((c) => c.token === issue.token) as Check
			const backgrounds = check.backgrounds(draft)
			const current = draft.colors[issue.token] as string
			let next = pushContrast(current, backgrounds, issue.min)
			const worst = Math.min(...backgrounds.map((bg) => contrastRatio(next, bg)))
			if (worst < issue.min) {
				// backgrounds too varied for one colour: use whichever suits the typical one
				next = readableOn(average(backgrounds))
				if (issue.token === 'textOnAccent') {
					// darken or lighten the accent as well so the icon stands out
					const away = next === '#FFFFFF' ? '#000000' : '#FFFFFF'
					const shift = (list: string[]) => list.map((c) => mix(c, away, 0.35))
					draft.colors.accentGradient = shift(draft.colors.accentGradient)
					draft.colors.playButtonGradient = shift(draft.colors.playButtonGradient ?? draft.colors.accentGradient)
					draft.colors.pauseButtonGradient = shift(draft.colors.pauseButtonGradient ?? draft.colors.accentGradient)
				}
			}
			draft.colors[issue.token] = next
		}
	})
}

// ------------------------------------------------------------------
// Colour edits that keep related colours together
// ------------------------------------------------------------------

/** Changes the accent and everything that is meant to match it. */
export function applyAccent(input: ThemeStyle, primary: string, secondary?: string): ResolvedTheme {
	return editTheme(input, (d) => {
		const second = secondary ?? mix(primary, '#FFFFFF', 0.3)
		const pair = [primary, second]
		const c = d.colors
		c.accentPrimary = primary
		c.accentSecondary = second
		c.accentGradient = pair
		c.progressFillGradient = pair
		c.waveformGradient = pair
		c.glowColor = withAlpha(primary, 0.5)
		// the green/red gel buttons are part of the aqua look; other looks follow the accent
		if (d.look.material !== 'gloss') {
			c.playButtonGradient = pair
			c.pauseButtonGradient = pair
		}
		d.metrics.shadowAccent.color = withAlpha(primary, 0.4)
	})
}

export type PaletteMode = 'dark' | 'light' | 'vivid'

/** A complete matching set of colours from one hue, readable by construction. */
export function generatePalette(input: ThemeStyle, hue: number, mode: PaletteMode): ResolvedTheme {
	const painted = editTheme(input, (d) => {
		const c = d.colors
		const h2 = hue + 38
		const dark = mode !== 'light'
		const accent = hsv(hue, mode === 'light' ? 0.82 : 0.75, mode === 'light' ? 0.82 : 1)
		const accent2 = hsv(h2, 0.65, mode === 'light' ? 0.9 : 1)

		c.backgroundGradient =
			mode === 'dark'
				? [hsv(hue - 20, 0.65, 0.13), hsv(hue, 0.6, 0.22), hsv(h2, 0.55, 0.1)]
				: mode === 'light'
					? [hsv(hue - 20, 0.1, 0.99), hsv(hue, 0.16, 0.95), hsv(h2, 0.2, 0.9)]
					: [hsv(hue - 45, 0.85, 0.4), hsv(hue, 0.9, 0.28), hsv(h2 + 20, 0.85, 0.16)]
		c.backgroundGradientStart = { x: 0, y: 0 }
		c.backgroundGradientEnd = { x: 0.6, y: 1 }

		c.cardGradient = dark
			? [withAlpha(hsv(hue, 0.45, 0.28), 0.78), withAlpha(hsv(hue, 0.55, 0.16), 0.72)]
			: [withAlpha('#FFFFFF', 0.78), withAlpha(hsv(hue, 0.08, 0.98), 0.6)]
		c.cardBorderColor = dark ? withAlpha(accent, 0.32) : withAlpha('#FFFFFF', 0.9)
		if (d.look.material === 'soft') {
			// soft surfaces are the background itself, raised
			const base = dark ? hsv(hue, 0.25, 0.2) : hsv(hue, 0.07, 0.93)
			c.backgroundGradient = [base, base]
			c.cardGradient = [base, base]
			c.cardBorderColor = withAlpha('#FFFFFF', dark ? 0.06 : 0.6)
		}

		c.textPrimary = dark ? hsv(hue, 0.07, 0.98) : hsv(hue, 0.6, 0.16)
		c.textSecondary = dark ? hsv(hue, 0.2, 0.85) : hsv(hue, 0.4, 0.32)
		c.textMuted = dark ? hsv(hue, 0.22, 0.68) : hsv(hue, 0.25, 0.45)
		c.accentPrimary = accent
		c.accentSecondary = accent2
		c.accentGradient = [accent, accent2]
		c.textOnAccent = readableOn(mix(accent, accent2, 0.5))
		c.progressFillGradient = [accent, accent2]
		c.waveformGradient = [accent, accent2]
		c.playButtonGradient = [accent, accent2]
		c.pauseButtonGradient = [accent2, accent]
		c.glowColor = withAlpha(accent, 0.5)
		c.controlBackground = dark ? withAlpha('#FFFFFF', 0.14) : withAlpha('#FFFFFF', 0.85)
		c.controlBackgroundActive = dark ? withAlpha(accent, 0.28) : withAlpha(accent, 0.18)
		if (d.look.material === 'soft') c.controlBackground = c.cardGradient[0]
		c.controlIcon = c.textPrimary
		c.progressTrack = dark ? withAlpha('#FFFFFF', 0.14) : withAlpha('#000000', 0.12)
		c.tabBarBackground = dark ? withAlpha(hsv(hue, 0.55, 0.1), 0.92) : withAlpha('#FFFFFF', 0.85)
		c.tabBarActive = dark ? accent : hsv(hue, 0.85, 0.5)
		c.tabBarInactive = c.textMuted
		c.shadowColor = dark ? 'rgba(0, 0, 0, 0.45)' : withAlpha(hsv(hue, 0.5, 0.35), 0.22)
		c.divider = dark ? withAlpha('#FFFFFF', 0.08) : withAlpha('#000000', 0.08)
		c.overlay = 'rgba(0, 0, 0, 0.55)'
		c.titleBarGradient = c.cardGradient
		c.innerPanelBackground = dark ? withAlpha(hsv(hue, 0.55, 0.08), 0.65) : withAlpha('#FFFFFF', 0.55)
		c.sceneColors = [hsv(hue - 40, 0.55, 1), accent, accent2, hsv(h2 + 60, 0.5, 1)]
		c.headingColor = c.textPrimary
		c.headingShadow = dark ? 'rgba(0, 0, 0, 0.6)' : 'rgba(255, 255, 255, 0.8)'
		if (d.typography.textShadowColor) d.typography.textShadowColor = c.headingShadow
		const soft = d.look.material === 'soft'
		for (const s of [d.metrics.shadowLight, d.metrics.shadowMedium, d.metrics.shadowHeavy]) {
			s.color = soft ? (dark ? '#05060A' : hsv(hue, 0.2, 0.72)) : c.shadowColor
		}
		d.metrics.shadowAccent.color = withAlpha(accent, 0.4)
	})
	return fixReadability(painted)
}

export const MATERIAL_SCENES: Record<ThemeMaterial, BackdropScene> = {
	gloss: 'bubbles',
	frost: 'silk',
	liquid: 'liquid',
	soft: 'soft',
	metal: 'brushed',
	brass: 'gears',
	neon: 'synthwave',
}

/** Switches how surfaces are drawn, adjusting what that material needs. */
export function applyMaterial(input: ThemeStyle, material: ThemeMaterial): ResolvedTheme {
	const next = editTheme(input, (d) => {
		const from = d.look.material
		d.look.material = material
		// the wallpaper is what liquid glass bends, so the two go together
		if (material === 'liquid') d.look.backdrop.scene = 'liquid'
		else if (from === 'liquid' && d.look.backdrop.scene === 'liquid') d.look.backdrop.scene = MATERIAL_SCENES[material]
		if (material === 'soft') {
			const base = composite(d.colors.backgroundGradient[0], '#808080')
			d.colors.backgroundGradient = [base, base]
			d.colors.cardGradient = [base, base]
			d.colors.controlBackground = base
			const light = rgbToHsv(parseRgba(base) ?? { r: 128, g: 128, b: 128 })
			const dark = hsv(light.h, Math.min(1, light.s + 0.12), light.v * 0.72)
			d.metrics.shadowLight.color = dark
			d.metrics.shadowMedium.color = dark
			d.metrics.shadowHeavy.color = dark
		}
	})
	return next
}

/** A random but coherent look. Pass a seeded `random` to repeat one. */
export function surpriseTheme(input: ThemeStyle, random: () => number = Math.random): ResolvedTheme {
	const pick = <T>(list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))]
	const range = (min: number, max: number) => Math.round(min + random() * (max - min))
	const material = pick(['gloss', 'frost', 'liquid', 'soft', 'metal', 'brass', 'neon'] as const)
	const mode: PaletteMode = material === 'liquid' ? 'light' : pick(['dark', 'light', 'vivid'] as const)

	const shaped = editTheme(applyMaterial(input, material), (d) => {
		d.look.backdrop.scene =
			material === 'liquid' ? 'liquid' : pick(['bubbles', 'soft', 'brushed', 'gears', 'aurora', 'synthwave', 'silk'] as const)
		d.look.backdrop.intensity = 0.5 + random() * 0.4
		d.look.surface = { sheen: random(), glow: material === 'neon' ? 0.4 + random() * 0.6 : random() * 0.4 }
		d.look.slider = { thickness: range(4, 11), thumbSize: range(14, 22), thumb: pick(['dot', 'ring', 'pill', 'jewel'] as const) }
		d.look.buttons.shape = pick(['circle', 'circle', 'squircle', 'square'] as const)
		d.look.tabBar.indicator = pick(['pill', 'glow', 'line', 'inset'] as const)
		d.look.heading.casing = pick(['none', 'none', 'uppercase', 'lowercase'] as const)
		const radius = range(6, 30)
		d.metrics.borderRadiusLarge = radius
		d.metrics.borderRadiusMedium = Math.round(radius * 0.66)
		d.metrics.borderRadiusSmall = Math.round(radius * 0.4)
		d.typography.fontFamily = pick([undefined, 'Rajdhani_600SemiBold', 'Orbitron_600SemiBold', 'serif', 'sans-serif-condensed'])
	})
	return generatePalette(shaped, random() * 360, mode)
}

// ------------------------------------------------------------------
// Resetting
// ------------------------------------------------------------------

export type StudioSection = 'colors' | 'scene' | 'surfaces' | 'type' | 'controls' | 'player'

/** Puts one section back to how the starting theme had it. */
export function resetSection(input: ThemeStyle, original: ThemeStyle, section: StudioSection): ResolvedTheme {
	const from = cloneTheme(normalizeTheme(original))
	return editTheme(input, (d) => {
		if (section === 'colors') {
			d.colors = { ...from.colors, sceneColors: d.colors.sceneColors, backgroundGradient: d.colors.backgroundGradient }
			d.metrics.shadowAccent = from.metrics.shadowAccent
		} else if (section === 'scene') {
			d.look.backdrop = from.look.backdrop
			d.colors.sceneColors = from.colors.sceneColors
			d.colors.backgroundGradient = from.colors.backgroundGradient
			d.colors.backgroundGradientStart = from.colors.backgroundGradientStart
			d.colors.backgroundGradientEnd = from.colors.backgroundGradientEnd
		} else if (section === 'surfaces') {
			d.look.material = from.look.material
			d.look.surface = from.look.surface
			d.metrics = from.metrics
			d.colors.cardBorderWidth = from.colors.cardBorderWidth
			d.liquidGlass = from.liquidGlass
		} else if (section === 'type') {
			d.typography = from.typography
			d.look.heading = from.look.heading
		} else if (section === 'controls') {
			d.look.slider = from.look.slider
			d.look.buttons = from.look.buttons
			d.look.tabBar = from.look.tabBar
			d.widgets.volumeControl = from.widgets.volumeControl
			d.widgets.playButton = from.widgets.playButton
		} else {
			d.look.carousel = from.look.carousel
			d.widgets.artworkDisplay = from.widgets.artworkDisplay
			d.widgets.audioReactivity = from.widgets.audioReactivity
		}
	})
}

/** The theme a skin started from, for resets. */
export function originalOf(theme: ThemeStyle): ThemeStyle {
	return findBuiltIn(theme.baseThemeId) ?? findBuiltIn(theme.id) ?? theme
}
