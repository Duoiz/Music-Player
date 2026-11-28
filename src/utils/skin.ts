/**
 * Turns a theme into ready-made styles. This is the only place that knows what
 * each material looks like; components just apply what they get. Pure.
 */
import type { TextStyle, ViewStyle } from 'react-native'
import type { ResolvedTheme } from '../types'
import { composite, luminance, mix, withAlpha } from './color'

export type Rivets = 'brass' | 'steel' | null

export interface Skin {
	/** screen titles and the Now Playing text */
	heading: TextStyle
	headingMuted: TextStyle
	card: {
		/** highlight painted over the top half of a card */
		sheen: [string, string, string] | null
		boxShadow?: string
		edge: ViewStyle
		rivets: Rivets
	}
	/** panels that sit darker than a card (aqua look) */
	insetVariant: 'default' | 'dark'
	field: ViewStyle
	slider: {
		track: string
		fill: string
		thickness: number
		trackStyle: ViewStyle
		thumbWidth: number
		thumb: ViewStyle
	}
	/** round buttons around the play button */
	control: (size: number) => ViewStyle
	play: {
		radius: (size: number) => number
		gradient: (isPlaying: boolean) => string[]
		icon: string
		ring: ViewStyle
		shadow: string
	}
	tab: {
		indicator: ViewStyle
		/** how the indicator sits in its slot */
		indicatorKind: ResolvedTheme['look']['tabBar']['indicator']
		label: TextStyle
		activeGlow: TextStyle | undefined
		bar: ViewStyle
		blurTint: 'light' | 'dark' | 'default'
	}
	row: {
		base: ViewStyle
		active: ViewStyle
		meta: TextStyle
		metaActive: string
	}
	isLight: boolean
}

const buttonRadius = (shape: ResolvedTheme['look']['buttons']['shape'], size: number) =>
	shape === 'circle' ? size / 2 : Math.round(size * (shape === 'squircle' ? 0.34 : 0.16))

/** The pair of shadows that makes a soft surface look raised or pressed in. */
export function softShadows(theme: ResolvedTheme, depth: number, inset = false): string {
	const base = composite(theme.colors.cardGradient[0], theme.colors.backgroundGradient[0])
	const light = withAlpha(mix(base, '#FFFFFF', luminance(base) < 0.2 ? 0.14 : 0.92), 1)
	const dark = withAlpha(theme.metrics.shadowMedium.color, 0.75)
	const prefix = inset ? 'inset ' : ''
	const blur = depth * 2
	return `${prefix}${depth}px ${depth}px ${blur}px ${dark}, ${prefix}${-depth}px ${-depth}px ${blur}px ${light}`
}

export function getSkin(theme: ResolvedTheme): Skin {
	const { colors, metrics, typography, look } = theme
	const material = look.material
	const accent = colors.accentPrimary
	const isLight = luminance(colors.textPrimary) < 0.35
	const glow = look.surface.glow
	const halo = (strength: number, size: number) =>
		`0px 0px ${size}px ${withAlpha(accent, Math.min(1, strength))}`

	const casing = look.heading.casing
	const heading: TextStyle = {
		color: colors.headingColor,
		fontFamily: typography.fontFamily,
		letterSpacing: look.heading.spacing,
		textTransform: casing === 'none' ? 'none' : casing,
		textShadowColor: colors.headingShadow,
		textShadowOffset: material === 'neon' ? { width: 0, height: 0 } : { width: 0, height: 1 },
		textShadowRadius: material === 'neon' ? 10 : 4,
	}
	const headingMuted: TextStyle = {
		...heading,
		color: withAlpha(colors.headingColor ?? colors.textPrimary, 0.82),
		letterSpacing: Math.max(0, look.heading.spacing / 2),
	}

	// ---------------- cards ----------------
	const sheen = look.surface.sheen
	const cardSheen: Skin['card']['sheen'] =
		sheen <= 0.02 || material === 'soft'
			? null
			: material === 'gloss' || material === 'frost' || material === 'liquid'
				? [`rgba(255, 255, 255, ${(sheen * 0.5).toFixed(2)})`, `rgba(255, 255, 255, ${(sheen * 0.1).toFixed(2)})`, 'rgba(255, 255, 255, 0)']
				: [`rgba(255, 255, 255, ${(sheen * 0.22).toFixed(2)})`, 'rgba(255, 255, 255, 0.01)', 'rgba(255, 255, 255, 0)']

	const edge: ViewStyle =
		material === 'metal' || material === 'brass'
			? {
					borderTopColor: material === 'brass' ? withAlpha(colors.accentSecondary, 0.7) : 'rgba(255, 255, 255, 0.28)',
					borderBottomColor: 'rgba(0, 0, 0, 0.65)',
				}
			: material === 'gloss'
				? { borderTopColor: 'rgba(255, 255, 255, 0.95)' }
				: {}

	const cardShadow =
		material === 'soft'
			? softShadows(theme, 6)
			: glow > 0.02
				? halo(glow * 0.55, material === 'neon' ? 18 : 22)
				: undefined

	// ---------------- sliders ----------------
	const { thickness, thumbSize, thumb: thumbStyle } = look.slider
	const fill =
		material === 'gloss'
			? colors.progressFillGradient[colors.progressFillGradient.length - 1]
			: colors.progressFillGradient[0]
	const trackStyle: ViewStyle = {
		height: thickness,
		borderRadius: material === 'metal' || material === 'brass' ? Math.min(3, thickness / 2) : thickness / 2,
		...(material === 'soft'
			? { boxShadow: softShadows(theme, Math.max(1, Math.round(thickness / 4)), true) }
			: material === 'metal' || material === 'brass'
				? { borderWidth: 1, borderColor: withAlpha(material === 'brass' ? accent : '#FFFFFF', 0.28) }
				: material === 'gloss'
					? { borderWidth: 1, borderColor: 'rgba(0, 100, 180, 0.35)', boxShadow: halo(0.35, 8) }
					: material === 'neon'
						? { boxShadow: halo(glow * 0.45, 8) }
						: {}),
	}
	const surfaceColor = composite(colors.cardGradient[0], colors.backgroundGradient[0])
	const knobShadow = '0px 2px 6px rgba(0, 0, 0, 0.35)'
	const dotThumb: ViewStyle = {
		width: thumbSize,
		height: thumbSize,
		borderRadius: thumbSize / 2,
		backgroundColor: '#FFFFFF',
		boxShadow: knobShadow,
	}
	const thumb: ViewStyle =
		thumbStyle === 'ring'
			? {
					...dotThumb,
					backgroundColor: material === 'soft' ? surfaceColor : '#FFFFFF',
					borderWidth: Math.max(3, Math.round(thumbSize / 5)),
					borderColor: accent,
					...(material === 'soft' ? { boxShadow: softShadows(theme, 3) } : {}),
				}
			: thumbStyle === 'pill'
				? {
						...dotThumb,
						width: Math.round(thumbSize * 1.55),
						height: Math.round(thumbSize * 0.9),
						borderWidth: 1,
						borderColor: 'rgba(255, 255, 255, 0.95)',
						backgroundColor: 'rgba(255, 255, 255, 0.92)',
					}
				: thumbStyle === 'jewel'
					? {
							...dotThumb,
							backgroundColor: accent,
							borderWidth: 2,
							borderColor: material === 'brass' ? colors.accentSecondary : '#FFFFFF',
							boxShadow: `${halo(0.95, 10)}, inset 2px 2px 3px rgba(255, 255, 255, 0.75)`,
						}
					: dotThumb

	// ---------------- buttons ----------------
	const shape = look.buttons.shape
	const control = (size: number): ViewStyle => ({
		width: size,
		height: size,
		borderRadius: buttonRadius(shape, size),
		backgroundColor: material === 'soft' ? surfaceColor : colors.controlBackground,
		justifyContent: 'center',
		alignItems: 'center',
		...(material === 'soft'
			? { boxShadow: softShadows(theme, 4) }
			: material === 'metal'
				? { borderWidth: 1.5, borderColor: 'rgba(255, 255, 255, 0.14)', boxShadow: '0px 4px 8px rgba(0, 0, 0, 0.55)' }
				: material === 'brass'
					? { borderWidth: 1.5, borderColor: withAlpha(accent, 0.6), boxShadow: '0px 4px 8px rgba(0, 0, 0, 0.55)' }
					: material === 'neon'
						? { borderWidth: 1, borderColor: withAlpha(accent, 0.6), boxShadow: halo(glow * 0.4, 12) }
						: material === 'gloss'
							? { borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.75)' }
							: material === 'frost'
								? { borderWidth: 1, borderColor: colors.cardBorderColor }
								: {}),
	})

	const ringed = material === 'gloss' || theme.widgets.playButton === 'tactile-toggle'
	const play: Skin['play'] = {
		radius: (size) => buttonRadius(shape, size),
		gradient: (isPlaying) =>
			material === 'gloss'
				? (isPlaying ? colors.pauseButtonGradient : colors.playButtonGradient) ?? colors.accentGradient
				: colors.accentGradient,
		icon: colors.textOnAccent,
		ring: ringed
			? {
					borderWidth: material === 'brass' || material === 'metal' ? 3 : 1.5,
					borderColor:
						material === 'brass'
							? colors.accentSecondary
							: material === 'metal'
								? '#4A4A50'
								: 'rgba(255, 255, 255, 0.75)',
				}
			: {},
		shadow:
			material === 'soft'
				? softShadows(theme, 5)
				: `0px 4px 14px ${withAlpha(metrics.shadowAccent.color, Math.min(0.75, 0.35 + glow * 0.4))}`,
	}

	// ---------------- tab bar ----------------
	const indicatorKind = look.tabBar.indicator
	const translucentWhite = material === 'gloss' || material === 'liquid'
	const indicator: ViewStyle =
		indicatorKind === 'none'
			? {}
			: indicatorKind === 'line'
				? { height: 4, borderRadius: 2, backgroundColor: accent, boxShadow: halo(0.9, 8) }
				: indicatorKind === 'glow'
					? {
							backgroundColor: translucentWhite ? 'rgba(255, 255, 255, 0.5)' : withAlpha(accent, 0.16),
							borderWidth: 1,
							borderColor: translucentWhite ? 'rgba(255, 255, 255, 0.85)' : withAlpha(accent, 0.55),
							boxShadow: halo(0.6, 14),
						}
					: indicatorKind === 'inset'
						? material === 'soft'
							? { backgroundColor: surfaceColor, boxShadow: softShadows(theme, 3, true) }
							: {
									backgroundColor: 'rgba(0, 0, 0, 0.28)',
									borderWidth: 1,
									borderColor: withAlpha(accent, 0.35),
									boxShadow: 'inset 0px 3px 6px rgba(0, 0, 0, 0.55)',
								}
						: translucentWhite
							? {
									backgroundColor: material === 'liquid' ? 'rgba(255, 255, 255, 0.6)' : 'rgba(255, 255, 255, 0.5)',
									borderWidth: 1,
									borderColor: 'rgba(255, 255, 255, 0.9)',
								}
							: { backgroundColor: withAlpha(accent, 0.19) }

	const aqua = material === 'gloss'
	const tab: Skin['tab'] = {
		indicator,
		indicatorKind,
		label: {
			fontSize: Math.max(8, typography.captionSize - 1),
			fontFamily: aqua ? 'Orbitron_600SemiBold' : typography.fontFamily,
			textTransform: aqua || casing === 'uppercase' ? 'uppercase' : casing === 'lowercase' ? 'lowercase' : 'none',
			letterSpacing: aqua ? 1 : 0,
		},
		activeGlow:
			aqua || material === 'neon'
				? {
						textShadowColor: aqua ? 'rgba(255, 255, 255, 0.8)' : withAlpha(accent, 0.9),
						textShadowOffset: { width: 0, height: 0 },
						textShadowRadius: 8,
					}
				: undefined,
		bar: {
			backgroundColor: colors.tabBarBackground,
			borderColor: aqua ? 'rgba(255, 255, 255, 0.5)' : material === 'neon' || material === 'brass' ? withAlpha(accent, 0.4) : colors.divider,
		},
		blurTint: aqua || material === 'liquid' ? 'light' : isLight ? 'default' : 'dark',
	}

	// ---------------- song rows ----------------
	const accentEdge = material === 'metal' || material === 'brass' || material === 'neon' || aqua
	const row: Skin['row'] = {
		base: aqua
			? { borderBottomWidth: 1, borderBottomColor: 'rgba(255, 255, 255, 0.12)', borderLeftWidth: 2, borderLeftColor: 'transparent' }
			: accentEdge
				? { borderRadius: metrics.borderRadiusSmall, borderLeftWidth: 3, borderLeftColor: 'transparent' }
				: { borderRadius: metrics.borderRadiusSmall },
		active: {
			backgroundColor: aqua ? withAlpha(accent, 0.2) : colors.controlBackgroundActive,
			...(accentEdge ? { borderLeftColor: withAlpha(accent, 0.9) } : {}),
			...(material === 'soft' ? { boxShadow: softShadows(theme, 3, true) } : {}),
		},
		meta: {
			color: colors.textMuted,
			fontSize: aqua ? 9 : typography.captionSize,
			fontFamily: aqua ? 'Orbitron_600SemiBold' : typography.fontFamily,
		},
		metaActive: aqua ? colors.textPrimary : accent,
	}

	const field: ViewStyle =
		material === 'soft'
			? { backgroundColor: surfaceColor, borderColor: 'transparent', boxShadow: softShadows(theme, 3, true) }
			: material === 'gloss'
				? { backgroundColor: 'rgba(255, 255, 255, 0.65)', borderColor: 'rgba(255, 255, 255, 0.85)', boxShadow: halo(0.25, 10) }
				: {
						backgroundColor: colors.controlBackground,
						borderColor: colors.cardBorderColor,
						...(glow > 0.3 ? { boxShadow: halo(glow * 0.3, 10) } : {}),
					}

	return {
		heading,
		headingMuted,
		card: {
			sheen: cardSheen,
			boxShadow: cardShadow,
			edge,
			rivets: material === 'brass' ? 'brass' : material === 'metal' ? 'steel' : null,
		},
		insetVariant: aqua ? 'dark' : 'default',
		field,
		slider: {
			track: colors.progressTrack,
			fill,
			thickness,
			trackStyle,
			thumbWidth: (thumb.width as number) ?? thumbSize,
			thumb,
		},
		control,
		play,
		tab,
		row,
		isLight,
	}
}
