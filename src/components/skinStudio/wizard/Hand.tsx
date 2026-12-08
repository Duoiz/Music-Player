/** The pointing hand: it taps, drags or spreads two fingers to show the move. */
import React, { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import Animated, {
	Easing,
	cancelAnimation,
	useAnimatedStyle,
	useSharedValue,
	withDelay,
	withRepeat,
	withSequence,
	withSpring,
	withTiming,
	type SharedValue,
} from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'
import { centreOf, type Rect } from './places'

const SIZE = 52
/** where the fingertip sits inside the icon */
const TIP = { x: 0.43, y: 0.1 }

export function Hand({
	gesture,
	spot,
	dest,
	grip,
	screen,
	still,
}: {
	gesture: 'tap' | 'drag' | 'pinch'
	spot: Rect
	dest: Rect | null
	/** where a drag takes hold */
	grip: { x: number; y: number } | null
	screen: Rect
	still: boolean
}) {
	const middle = centreOf(spot)
	const from = grip ?? middle
	const end = dest ? centreOf(dest) : { x: middle.x, y: middle.y - 140 }
	// the finger travels as far as the part has to
	const to = { x: from.x + end.x - middle.x, y: from.y + end.y - middle.y }
	// the hand reaches in from the middle of the screen, so it never hangs off an edge
	const dx = from.x - screen.width / 2
	const dy = from.y - screen.height / 2
	const reach = Math.hypot(dx, dy)
	const angle = reach < 60 || gesture === 'drag' ? -18 : (Math.atan2(dx, -dy) * 180) / Math.PI

	const x = useSharedValue(from.x)
	const y = useSharedValue(from.y)
	const t = useSharedValue(0)

	useEffect(() => {
		x.value = still ? from.x : withSpring(from.x, { damping: 17, stiffness: 150 })
		y.value = still ? from.y : withSpring(from.y, { damping: 17, stiffness: 150 })
	}, [from.x, from.y, still, x, y])

	useEffect(() => {
		cancelAnimation(t)
		t.value = 0
		if (still) return
		const ease = Easing.inOut(Easing.quad)
		t.value =
			gesture === 'tap'
				? withRepeat(withTiming(1, { duration: 620, easing: ease }), -1, true)
				: withRepeat(
						withSequence(
							withDelay(250, withTiming(1, { duration: 1250, easing: ease })),
							withDelay(250, withTiming(0, { duration: 1 })),
						),
						-1,
					)
		return () => cancelAnimation(t)
	}, [gesture, still, t])

	const finger = useAnimatedStyle(() => {
		const dragging = gesture === 'drag'
		return {
			opacity: dragging && !still ? Math.min(1, (1 - t.value) * 5) : 1,
			transform: [
				{ translateX: x.value + (dragging ? (to.x - from.x) * t.value : 0) },
				{ translateY: y.value + (dragging ? (to.y - from.y) * t.value : 0) },
				{ rotate: `${angle}deg` },
				// lifts away along the finger between taps
				{ translateY: gesture === 'tap' ? t.value * 14 : 0 },
				{ scale: dragging ? 0.95 : 1 },
			],
		}
	})

	const ripple = useAnimatedStyle(() => ({
		opacity: gesture === 'tap' && !still ? Math.max(0, 0.7 - t.value) : 0,
		transform: [{ translateX: x.value }, { translateY: y.value }, { scale: 0.4 + t.value * 1.4 }],
	}))

	return (
		<View
			pointerEvents="none"
			style={StyleSheet.absoluteFill}
			importantForAccessibility="no-hide-descendants"
		>
			{gesture === 'pinch' ? (
				<>
					<Fingertip x={from.x} y={from.y} side={-1} t={t} still={still} />
					<Fingertip x={from.x} y={from.y} side={1} t={t} still={still} />
				</>
			) : (
				<>
					<Animated.View style={[styles.anchor, ripple]}>
						<View style={styles.ripple} />
					</Animated.View>
					<Animated.View style={[styles.anchor, finger]}>
						<MaterialCommunityIcons
							name="hand-pointing-up"
							size={SIZE}
							color="#FFFFFF"
							style={styles.icon}
						/>
					</Animated.View>
				</>
			)}
		</View>
	)
}

/** one of the two fingers of a spread, moving out along a diagonal */
function Fingertip({
	x,
	y,
	side,
	t,
	still,
}: {
	x: number
	y: number
	side: 1 | -1
	t: SharedValue<number>
	still: boolean
}) {
	const style = useAnimatedStyle(() => {
		const k = still ? 0.6 : t.value
		const away = 14 + k * 74
		return {
			opacity: still ? 1 : Math.min(1, (1 - k) * 4),
			transform: [{ translateX: x + side * away * 0.7 }, { translateY: y - side * away * 0.7 }],
		}
	})

	return (
		<Animated.View style={[styles.anchor, style]}>
			<View style={styles.tip} />
			<MaterialCommunityIcons
				name={side > 0 ? 'arrow-top-right' : 'arrow-bottom-left'}
				size={22}
				color={STUDIO.accent}
				style={[styles.arrow, { left: side > 0 ? 10 : -32, top: side > 0 ? -32 : 10 }]}
			/>
		</Animated.View>
	)
}

const styles = StyleSheet.create({
	/** a point: everything inside is placed around it */
	anchor: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
	icon: {
		position: 'absolute',
		left: -SIZE * TIP.x,
		top: -SIZE * TIP.y,
		width: SIZE,
		height: SIZE,
		textShadowColor: 'rgba(0, 0, 0, 0.75)',
		textShadowOffset: { width: 0, height: 3 },
		textShadowRadius: 8,
	},
	ripple: {
		position: 'absolute',
		left: -22,
		top: -22,
		width: 44,
		height: 44,
		borderRadius: 22,
		borderWidth: 3,
		borderColor: '#FFFFFF',
	},
	tip: {
		position: 'absolute',
		left: -18,
		top: -18,
		width: 36,
		height: 36,
		borderRadius: 18,
		borderWidth: 3,
		borderColor: '#FFFFFF',
		backgroundColor: 'rgba(56, 225, 255, 0.55)',
		boxShadow: '0px 3px 12px rgba(0, 0, 0, 0.6)',
	},
	arrow: { position: 'absolute' },
})
