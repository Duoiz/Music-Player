import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../ThemeProvider'
import { BackgroundParticles } from '../BackgroundParticles'
import { usePlayerStore } from '../../stores/playerStore'

export interface HeaderAction {
	icon: keyof typeof Ionicons.glyphMap
	label: string
	onPress: () => void
	busy?: boolean
}

interface ScreenShellProps {
	title: string
	subtitle?: string
	onBack?: () => void
	/** at most two */
	actions?: HeaderAction[]
	/** false on screens that don't sit above the tab bar */
	aboveTabBar?: boolean
	children: React.ReactNode
}

/** Height the floating tab bar covers, with and without the mini player. */
export function useTabBarSpace(): number {
	const insets = useSafeAreaInsets()
	const hasTrack = usePlayerStore((s) => s.currentTrack !== null)
	return Math.max(insets.bottom, 16) + 66 + (hasTrack ? 62 : 0)
}

/**
 * Standard screen frame: themed background, one header line and a body that
 * fills exactly the space left over, so screens don't need to scroll.
 */
export function ScreenShell({ title, subtitle, onBack, actions = [], aboveTabBar = true, children }: ScreenShellProps) {
	const theme = useTheme()
	const tabBarSpace = useTabBarSpace()
	const titleColor = theme.id === 'frutiger-aero' ? '#FFFFFF' : theme.colors.textPrimary

	return (
		<LinearGradient
			colors={theme.colors.backgroundGradient as [string, string, ...string[]]}
			start={theme.colors.backgroundGradientStart}
			end={theme.colors.backgroundGradientEnd}
			style={styles.fill}
		>
			<BackgroundParticles />
			<SafeAreaView style={styles.fill} edges={aboveTabBar ? ['top'] : ['top', 'bottom']}>
				<View style={styles.header}>
					{onBack && (
						<Pressable
							onPress={onBack}
							accessibilityLabel="Back"
							style={[styles.round, { backgroundColor: theme.colors.controlBackground }]}
						>
							<Ionicons name="chevron-back" size={22} color={theme.colors.controlIcon} />
						</Pressable>
					)}
					<View style={styles.titles}>
						<Text
							numberOfLines={1}
							accessibilityRole="header"
							style={[
								styles.title,
								{
									color: titleColor,
									fontFamily: theme.typography.fontFamily,
									fontSize: onBack ? 22 : 30,
								},
							]}
						>
							{title}
						</Text>
						{!!subtitle && (
							<Text numberOfLines={1} style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
								{subtitle}
							</Text>
						)}
					</View>
					{actions.slice(0, 2).map((action) => (
						<Pressable
							key={action.label}
							onPress={action.onPress}
							disabled={action.busy}
							accessibilityLabel={action.label}
							style={[
								styles.round,
								{ backgroundColor: theme.colors.controlBackground, opacity: action.busy ? 0.4 : 1 },
							]}
						>
							<Ionicons name={action.icon} size={20} color={theme.colors.controlIcon} />
						</Pressable>
					))}
				</View>
				<View style={[styles.body, aboveTabBar && { paddingBottom: tabBarSpace }]}>{children}</View>
			</SafeAreaView>
		</LinearGradient>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
	titles: { flex: 1 },
	title: { fontWeight: '800', letterSpacing: -0.5 },
	subtitle: { fontSize: 13, marginTop: 1 },
	round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
	body: { flex: 1, paddingHorizontal: 16 },
})
