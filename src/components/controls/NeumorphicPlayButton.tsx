import React, { useState } from 'react'
import { StyleSheet, Pressable } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated'
import { useSkin, useTheme } from '../ThemeProvider'
import { composite, mix, withAlpha } from '../../utils/color'
import { softShadows } from '../../utils/skin'

interface NeumorphicPlayButtonProps {
	isPlaying: boolean
	onPress: () => void
	size?: number
}

/**
 * Tactile Neumorphic / Skeuomorphic Play/Pause Button.
 * Features an extruded surface that visibly depresses into an inset well on press.
 * Its plastic or metal takes the theme's own colours.
 */
export function NeumorphicPlayButton({ isPlaying, onPress, size = 76 }: NeumorphicPlayButtonProps) {
	const theme = useTheme()
	const skin = useSkin()
	const [isPressed, setIsPressed] = useState(false)

	const material = theme.look.material
	const isSoft = material === 'soft'
	const behind = composite(theme.colors.cardGradient[0], theme.colors.backgroundGradient[0])
	const base = isSoft ? behind : composite(theme.colors.controlBackground, behind)
	const accent = theme.colors.accentPrimary
	const radius = skin.play.radius(size)

	const cap = isPressed
		? [mix(base, '#000000', isSoft ? 0.08 : 0.35), base]
		: isSoft
			? [mix(base, '#FFFFFF', 0.55), base, mix(base, '#000000', 0.04)]
			: [mix(base, '#FFFFFF', 0.18), base, mix(base, '#000000', 0.4)]

	const shadow = isSoft
		? softShadows(theme, isPressed ? 4 : 7, isPressed)
		: isPressed
			? 'inset 0px 4px 9px rgba(0, 0, 0, 0.65)'
			: '0px 8px 14px rgba(0, 0, 0, 0.5)'

	const border =
		material === 'brass'
			? theme.colors.accentSecondary
			: material === 'neon'
				? withAlpha(accent, 0.7)
				: isSoft || skin.isLight
					? 'rgba(255, 255, 255, 0.85)'
					: 'rgba(255, 255, 255, 0.2)'

	const animatedStyle = useAnimatedStyle(() => ({
		transform: [{ scale: withTiming(isPressed ? 0.94 : 1.0, { duration: 160 }) }],
	}))

	return (
		<Pressable
			onPressIn={() => setIsPressed(true)}
			onPressOut={() => setIsPressed(false)}
			onPress={onPress}
			style={styles.pressable}
			accessibilityRole="button"
			accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
		>
			<Animated.View
				style={[{ width: size, height: size, borderRadius: radius, boxShadow: shadow }, animatedStyle]}
			>
				<LinearGradient
					colors={cap as [string, string, ...string[]]}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={[
						styles.cap,
						{ borderRadius: radius, borderColor: border },
						isPressed && styles.capPressed,
					]}
				>
					{/* an accent ring around the icon */}
					<Animated.View
						style={[
							styles.ring,
							{
								width: size * 0.74,
								height: size * 0.74,
								borderRadius: skin.play.radius(size * 0.74),
								borderColor: withAlpha(accent, isPlaying ? 0.55 : 0.2),
							},
						]}
					>
						<Ionicons
							name={isPlaying ? 'pause' : 'play'}
							size={size * 0.42}
							color={accent}
							style={!isPlaying ? styles.playIconOffset : undefined}
						/>
					</Animated.View>
				</LinearGradient>
			</Animated.View>
		</Pressable>
	)
}

const styles = StyleSheet.create({
	pressable: {
		justifyContent: 'center',
		alignItems: 'center',
	},
	playIconOffset: {
		marginLeft: 3,
	},
	cap: {
		width: '100%',
		height: '100%',
		justifyContent: 'center',
		alignItems: 'center',
		borderWidth: 1.5,
		overflow: 'hidden',
	},
	capPressed: {
		borderColor: 'transparent',
	},
	ring: {
		justifyContent: 'center',
		alignItems: 'center',
		borderWidth: 2,
	},
})
