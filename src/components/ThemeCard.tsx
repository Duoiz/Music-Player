import React, { useMemo } from 'react'
import { Ionicons } from '@expo/vector-icons'
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { useSkin, useTheme } from './ThemeProvider'
import { AnimatedButton } from './AnimatedButton'
import { normalizeTheme } from '../utils/themeSchema'
import { getSkin } from '../utils/skin'
import { withAlpha } from '../utils/color'
import type { ThemeStyle } from '../types'

interface ThemeCardProps {
	themeStyle: ThemeStyle
	isActive: boolean
	isLocked: boolean
	onPress: () => void
	onRemix?: () => void
}

type Colors2 = [string, string, ...string[]]

/** A miniature of the theme: its backdrop, a card, a slider and the play button. */
function ThemePreview({ source, radius }: { source: ThemeStyle; radius: number }) {
	const { theme, skin } = useMemo(() => {
		const resolved = normalizeTheme(source)
		return { theme: resolved, skin: getSkin(resolved) }
	}, [source])
	const { colors, look, metrics } = theme
	const scene = colors.sceneColors ?? colors.accentGradient
	const cardRadius = Math.round(metrics.borderRadiusLarge * 0.5)
	const showScenery = look.backdrop.scene !== 'none'

	return (
		<LinearGradient
			colors={colors.backgroundGradient as Colors2}
			start={colors.backgroundGradientStart}
			end={colors.backgroundGradientEnd}
			style={[styles.preview, { borderRadius: radius }]}
		>
			{showScenery && (
				<>
					<View style={[styles.blobTop, { backgroundColor: withAlpha(scene[0], 0.55 * look.backdrop.intensity) }]} />
					<View style={[styles.blobBottom, { backgroundColor: withAlpha(scene[1], 0.55 * look.backdrop.intensity) }]} />
				</>
			)}
			<Text style={[styles.previewHeading, skin.heading]} numberOfLines={1}>
				Aa
			</Text>
			<LinearGradient
				colors={colors.cardGradient as Colors2}
				style={[
					styles.mockCard,
					{
						borderRadius: cardRadius,
						borderWidth: colors.cardBorderWidth,
						borderColor: colors.cardBorderColor,
						boxShadow: skin.card.boxShadow,
					},
					skin.card.edge,
				]}
			>
				<LinearGradient
					colors={colors.accentGradient as Colors2}
					style={[styles.mockArt, { borderRadius: Math.round(cardRadius * 0.6) }]}
				/>
				<View style={styles.mockColumn}>
					<View style={[styles.mockLine, { backgroundColor: colors.textPrimary, width: '78%' }]} />
					<View style={[styles.mockLine, { backgroundColor: colors.textSecondary, width: '52%' }]} />
					<View style={[styles.mockTrack, { backgroundColor: skin.slider.track }]}>
						<View style={[styles.mockFill, { backgroundColor: skin.slider.fill }]} />
					</View>
				</View>
				<LinearGradient
					colors={skin.play.gradient(false) as Colors2}
					style={[styles.mockPlay, { borderRadius: skin.play.radius(24) }, skin.play.ring, !!skin.play.ring.borderWidth && styles.thinRing]}
				>
					<Ionicons name="play" size={11} color={skin.play.icon} />
				</LinearGradient>
			</LinearGradient>
		</LinearGradient>
	)
}

/**
 * Preview card for the theme store.
 * Shows a mini mockup of the theme, name, author,
 * and free/premium badge.
 */
export function ThemeCard({ themeStyle, isActive, isLocked, onPress, onRemix }: ThemeCardProps) {
	const theme = useTheme()
	const skin = useSkin()

	return (
		<AnimatedButton
			style={[
				styles.container,
				{
					borderRadius: theme.metrics.borderRadiusMedium,
					borderWidth: isActive ? 2.5 : 1,
					borderColor: isActive ? theme.colors.accentPrimary : theme.colors.cardBorderColor,
					boxShadow: isActive
						? `0px 0px 16px ${withAlpha(theme.colors.accentPrimary, 0.55)}`
						: skin.card.boxShadow,
					opacity: isLocked ? 0.7 : 1,
					backgroundColor: theme.colors.cardGradient[0],
				},
			]}
			onPress={onPress}
			activeScale={0.95}
		>
			<View>
				<ThemePreview source={themeStyle} radius={Math.max(0, theme.metrics.borderRadiusMedium - 2)} />
				{isLocked && (
					<View style={styles.lockOverlay}>
						<Ionicons name="lock-closed" size={22} color="#FFFFFF" />
					</View>
				)}
			</View>

			{/* Theme info */}
			<View style={styles.info}>
				<View style={styles.nameRow}>
					<Text
						style={[
							styles.name,
							{
								color: theme.colors.textPrimary,
								fontSize: theme.typography.bodySize - 1,
								fontFamily: theme.typography.fontFamily,
							},
						]}
						numberOfLines={1}
					>
						{themeStyle.name}
					</Text>
					{themeStyle.isPremium && (
						<View
							style={[
								styles.premiumBadge,
								{ backgroundColor: withAlpha(theme.colors.accentPrimary, 0.14) },
							]}
						>
							<Text
								style={[
									styles.premiumText,
									{ color: theme.colors.textPrimary },
								]}
							>
								PRO
							</Text>
						</View>
					)}
				</View>

				<Text
					style={[
						styles.author,
						{ color: theme.colors.textSecondary, fontSize: theme.typography.captionSize },
					]}
					numberOfLines={1}
				>
					by {themeStyle.author}
				</Text>

				{/* Lineage Attribution */}
				{themeStyle.forkedFrom && (
					<View style={styles.lineageBadge}>
						<Ionicons name="git-branch-outline" size={10} color={theme.colors.textSecondary} />
						<Text
							style={[styles.lineageText, { color: theme.colors.textSecondary }]}
							numberOfLines={1}
						>
							From {themeStyle.forkedFrom.name}
						</Text>
					</View>
				)}

				{/* Footer Actions */}
				{onRemix && (
					<TouchableOpacity
						onPress={(e) => {
							e.stopPropagation()
							onRemix()
						}}
						style={[
							styles.remixBtn,
							{
								backgroundColor: withAlpha(theme.colors.accentPrimary, 0.12),
								borderColor: withAlpha(theme.colors.accentPrimary, 0.4),
							},
						]}
						hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
						accessibilityLabel={`Customize ${themeStyle.name}`}
					>
						<Ionicons name="color-wand-outline" size={12} color={theme.colors.textPrimary} />
						<Text style={[styles.remixBtnText, { color: theme.colors.textPrimary }]}>
							Customize
						</Text>
					</TouchableOpacity>
				)}
			</View>

			{/* Active indicator */}
			{isActive && (
				<View style={[styles.activeIndicator, { backgroundColor: theme.colors.accentPrimary }]}>
					<Ionicons name="checkmark" size={14} color={theme.colors.textOnAccent} />
				</View>
			)}
		</AnimatedButton>
	)
}

const styles = StyleSheet.create({
	container: {
		overflow: 'hidden',
		width: '100%',
	},
	preview: {
		height: 124,
		padding: 10,
		justifyContent: 'space-between',
		overflow: 'hidden',
	},
	blobTop: {
		position: 'absolute',
		width: 90,
		height: 90,
		borderRadius: 45,
		top: -34,
		right: -22,
	},
	blobBottom: {
		position: 'absolute',
		width: 70,
		height: 70,
		borderRadius: 35,
		bottom: -26,
		left: -18,
	},
	previewHeading: {
		fontSize: 20,
		fontWeight: '800',
	},
	mockCard: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 7,
		padding: 8,
	},
	mockArt: {
		width: 30,
		height: 30,
	},
	mockColumn: {
		flex: 1,
		gap: 4,
	},
	mockLine: {
		height: 4,
		borderRadius: 2,
		opacity: 0.85,
	},
	mockTrack: {
		height: 4,
		borderRadius: 2,
		overflow: 'hidden',
	},
	mockFill: {
		width: '60%',
		height: '100%',
	},
	mockPlay: {
		width: 24,
		height: 24,
		justifyContent: 'center',
		alignItems: 'center',
		overflow: 'hidden',
	},
	thinRing: {
		borderWidth: 1,
	},
	lockOverlay: {
		...StyleSheet.absoluteFillObject,
		backgroundColor: 'rgba(0, 0, 0, 0.45)',
		justifyContent: 'center',
		alignItems: 'center',
	},
	info: {
		padding: 10,
		gap: 2,
	},
	nameRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
	},
	name: {
		fontWeight: '600',
		flex: 1,
	},
	premiumBadge: {
		paddingHorizontal: 6,
		paddingVertical: 2,
		borderRadius: 4,
	},
	premiumText: {
		fontSize: 9,
		fontWeight: '800',
	},
	author: {
		fontWeight: '400',
	},
	activeIndicator: {
		position: 'absolute',
		top: 8,
		right: 8,
		width: 22,
		height: 22,
		borderRadius: 11,
		justifyContent: 'center',
		alignItems: 'center',
	},
	lineageBadge: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 3,
		marginTop: 2,
	},
	lineageText: {
		fontSize: 9,
		fontWeight: '600',
		flex: 1,
	},
	remixBtn: {
		flexDirection: 'row',
		alignItems: 'center',
		alignSelf: 'flex-start',
		gap: 4,
		paddingHorizontal: 8,
		paddingVertical: 4,
		borderRadius: 6,
		borderWidth: 1,
		marginTop: 6,
	},
	remixBtnText: {
		fontSize: 10,
		fontWeight: '700',
	},
})
