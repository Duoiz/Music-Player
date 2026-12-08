import React from 'react'
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native'
import { BlurView } from 'expo-blur'
import { LinearGradient } from 'expo-linear-gradient'
import { useSkin, useSurfaces, useTheme } from './ThemeProvider'
import { Dressing } from './Dressing'
import { LiquidGlassSurface, useLiquidGlassEnabled } from './glass/LiquidGlass'
import type { Rivets } from '../utils/skin'

interface GlassCardProps {
	children: React.ReactNode
	style?: StyleProp<ViewStyle>
	intensity?: 'light' | 'medium' | 'heavy'
	variant?: 'default' | 'dark'
	/** Stretch to fill the parent's height (use with a flex:1 style). */
	fill?: boolean
	/**
	 * Allow wallpaper refraction on liquid glass themes. Turn off for cards that
	 * float over other content, such as modals, where the wallpaper is not behind them.
	 */
	refract?: boolean
}

/** Screw heads in the corners of hardware panels. */
function CornerRivets({ kind, color }: { kind: Rivets; color: string }) {
	if (!kind) return null
	const metal: [string, string] = kind === 'brass' ? [color, '#4A3410'] : ['#E4E4EA', '#4A4A50']
	return (
		<>
			{[styles.topLeft, styles.topRight, styles.bottomLeft, styles.bottomRight].map((corner, i) => (
				<LinearGradient
					key={i}
					colors={metal}
					start={{ x: 0.2, y: 0.1 }}
					end={{ x: 0.9, y: 1 }}
					style={[styles.rivet, corner]}
					pointerEvents="none"
				/>
			))}
		</>
	)
}

/**
 * Reusable card surface. How it is drawn follows the theme's material:
 * - gloss / frost / liquid (fallback) / neon: blur + gradient + highlight
 * - soft: one solid slab raised by a light and a dark shadow
 * - metal / brass: bevelled solid panel with screws
 */
export function GlassCard({ children, style, intensity = 'medium', variant = 'default', fill = false, refract = true }: GlassCardProps) {
	const theme = useTheme()
	const skin = useSkin()
	const dressed = useSurfaces() !== null
	const liquidGlassEnabled = useLiquidGlassEnabled()
	const shadow = intensity === 'light'
		? theme.metrics.shadowLight
		: intensity === 'heavy'
			? theme.metrics.shadowHeavy
			: theme.metrics.shadowMedium

	const radius = theme.metrics.borderRadiusLarge
	const hasHalo = skin.card.boxShadow !== undefined

	const containerStyle: ViewStyle = {
		borderRadius: radius,
		...(hasHalo
			? { boxShadow: skin.card.boxShadow }
			: {
					shadowColor: shadow.color,
					shadowOffset: shadow.offset,
					shadowOpacity: shadow.opacity,
					shadowRadius: shadow.radius,
					elevation: shadow.elevation,
				}),
	}

	const sheen = skin.card.sheen && variant !== 'dark' && (
		<LinearGradient colors={skin.card.sheen} style={styles.sheen} pointerEvents="none" />
	)

	// Liquid glass: a refracting pane over the screen wallpaper
	if (liquidGlassEnabled && refract) {
		return (
			<LiquidGlassSurface radius={radius} style={style}>
				<View style={[styles.fill, fill && styles.grow, { padding: theme.metrics.cardPadding }]}>
					{children}
				</View>
			</LiquidGlassSurface>
		)
	}

	// Soft surfaces are solid and raised by their shadows alone
	if (theme.look.material === 'soft') {
		return (
			<View
				style={[
					containerStyle,
					{
						backgroundColor: theme.colors.cardGradient[0],
						padding: theme.metrics.cardPadding,
						borderWidth: theme.colors.cardBorderWidth,
						borderColor: theme.colors.cardBorderColor,
					},
					style,
				]}
			>
				{children}
			</View>
		)
	}

	const callerPadding = StyleSheet.flatten(style)?.padding
	const ownPadding = theme.useBlur ? undefined : callerPadding

	const panel = (
		<LinearGradient
			colors={
				dressed && variant !== 'dark'
					? ['transparent', 'transparent']
					: variant === 'dark' && theme.colors.innerPanelBackground
					? [theme.colors.innerPanelBackground, theme.colors.innerPanelBackground]
					: (theme.colors.cardGradient as [string, string, ...string[]])
			}
			start={{ x: 0, y: 0 }}
			end={{ x: 0, y: 1 }}
			style={[
				styles.fill,
				fill && styles.grow,
				{
					borderRadius: radius,
					// on hardware panels the caller's padding replaces the theme's
					padding: ownPadding ?? theme.metrics.cardPadding,
					borderWidth: theme.colors.cardBorderWidth,
					borderColor: theme.colors.cardBorderColor,
					overflow: 'hidden',
				},
				skin.card.edge,
			]}
		>
			{variant !== 'dark' && <Dressing part="card" />}
			{sheen}
			<CornerRivets kind={skin.card.rivets} color={theme.colors.accentPrimary} />
			{children}
		</LinearGradient>
	)

	// For themes that use blur (glass effect). The shadow sits outside the clipping view.
	if (theme.useBlur) {
		return (
			<View style={[containerStyle, style]}>
				<BlurView
					intensity={theme.metrics.blurIntensity}
					tint={skin.tab.blurTint}
					style={[styles.fill, fill && styles.grow, styles.clip, { borderRadius: radius }]}
				>
					{panel}
				</BlurView>
			</View>
		)
	}

	// Hardware panels
	return <View style={[containerStyle, style, styles.noPadding]}>{panel}</View>
}

const RIVET = 7
const INSET = 6

const styles = StyleSheet.create({
	fill: {
		width: '100%',
	},
	grow: {
		flex: 1,
	},
	clip: {
		overflow: 'hidden',
	},
	// the caller's padding is replaced by the panel's own
	noPadding: {
		padding: 0,
	},
	sheen: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
		height: '48%',
	},
	rivet: {
		position: 'absolute',
		width: RIVET,
		height: RIVET,
		borderRadius: RIVET / 2,
	},
	topLeft: { top: INSET, left: INSET },
	topRight: { top: INSET, right: INSET },
	bottomLeft: { bottom: INSET, left: INSET },
	bottomRight: { bottom: INSET, right: INSET },
})
