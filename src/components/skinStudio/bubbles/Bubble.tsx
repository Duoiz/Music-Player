/** One round button floating at the side of the screen. */
import React, { useEffect, useLayoutEffect, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import Animated, {
	useAnimatedStyle,
	useSharedValue,
	withDelay,
	withSpring,
} from 'react-native-reanimated'
import type { BubbleId } from '../../../stores/guideStore'
import { STUDIO } from '../../studio/controls'
import { GuideTarget } from '../GuideTarget'
import { BOUNCE } from '../feel'

export interface BubbleProps {
	id: BubbleId
	icon: keyof typeof Ionicons.glyphMap
	label: string
	side: 'left' | 'right'
	left: number
	top: number
	size: number
	/** its place in the column, which staggers the entrance */
	index: number
	/** its panel or mode is on */
	on?: boolean
	/** nothing to do right now */
	dim?: boolean
	/** slid out of the way */
	tucked?: boolean
	onPress: (id: BubbleId) => void
}

export function Bubble({ id, icon, label, side, left, top, size, index, on, dim, tucked, onPress }: BubbleProps) {
	const away = (side === 'left' ? -1 : 1) * (size + 30)
	const slide = useSharedValue(away)
	/** how far from its new spot a moved bubble still is */
	const lag = useSharedValue(0)
	const squash = useSharedValue(1)
	const was = useRef(top)

	useEffect(() => {
		slide.value = withDelay(index * 45, withSpring(tucked ? away : 0, BOUNCE))
	}, [slide, tucked, away, index])

	// the touch target jumps to its new place at once; the picture springs after it
	useLayoutEffect(() => {
		if (was.current === top) return
		lag.value = was.current - top + lag.value
		lag.value = withDelay(index * 20, withSpring(0, BOUNCE))
		was.current = top
	}, [top, lag, index])

	const style = useAnimatedStyle(() => ({
		transform: [{ translateX: slide.value }, { translateY: lag.value }, { scale: squash.value }],
	}))

	return (
		// a tucked bubble must not swallow touches meant for the skin beneath it
		<View style={StyleSheet.absoluteFill} pointerEvents={tucked ? 'none' : 'box-none'}>
			<GuideTarget id={`bubble:${id}`} style={[styles.spot, { left, top, width: size, height: size }]}>
				<Animated.View style={style}>
					<Pressable
						onPress={() => onPress(id)}
						onPressIn={() => {
							squash.value = withSpring(0.86, BOUNCE)
						}}
						onPressOut={() => {
							squash.value = withSpring(1, BOUNCE)
						}}
						hitSlop={4}
						accessibilityRole="button"
						accessibilityLabel={label}
						accessibilityState={{ selected: !!on, disabled: !!dim }}
						accessibilityElementsHidden={tucked}
						importantForAccessibility={tucked ? 'no-hide-descendants' : 'auto'}
						style={[styles.bubble, { width: size, height: size, borderRadius: size / 2 }, on && styles.on]}
					>
						<Ionicons
							name={icon}
							size={Math.round(size * 0.44)}
							color={on ? STUDIO.onAccent : STUDIO.text}
							style={dim ? styles.dim : undefined}
						/>
					</Pressable>
				</Animated.View>
			</GuideTarget>
		</View>
	)
}

const styles = StyleSheet.create({
	spot: { position: 'absolute' },
	bubble: {
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'rgba(19, 26, 44, 0.9)',
		borderWidth: 1,
		borderColor: 'rgba(255, 255, 255, 0.2)',
		boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.45)',
	},
	on: { backgroundColor: STUDIO.accent, borderColor: STUDIO.accent },
	dim: { opacity: 0.35 },
})
