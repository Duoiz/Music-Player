/** One dot per skin. The one in view stretches, and fills up while the tour is running. */
import React, { useEffect } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, {
	Easing,
	Extrapolation,
	cancelAnimation,
	interpolate,
	useAnimatedStyle,
	useSharedValue,
	withTiming,
	type SharedValue,
} from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'
import type { Entry } from './entries'

const DOT = 7
const LONG = 24

export function Pips({
	entries,
	current,
	scrollX,
	width,
	tour,
	onPick,
}: {
	entries: Entry[]
	current: number
	scrollX: SharedValue<number>
	width: number
	/** how long this page stays while touring, in ms; 0 when the tour is stopped */
	tour: number
	onPick: (index: number) => void
}) {
	return (
		<View style={styles.row}>
			{entries.map((entry, i) => (
				<Pressable
					key={entry.key}
					onPress={() => onPick(i)}
					hitSlop={{ top: 16, bottom: 16, left: 2, right: 2 }}
					accessibilityRole="button"
					accessibilityState={{ selected: i === current }}
					accessibilityLabel={`Show ${entry.name}, skin ${i + 1} of ${entries.length}`}
				>
					<Pip index={i} current={i === current} scrollX={scrollX} width={width} tour={tour} />
				</Pressable>
			))}
		</View>
	)
}

function Pip({
	index,
	current,
	scrollX,
	width,
	tour,
}: {
	index: number
	current: boolean
	scrollX: SharedValue<number>
	width: number
	tour: number
}) {
	const filled = useSharedValue(0)

	useEffect(() => {
		cancelAnimation(filled)
		if (current && tour > 0) {
			filled.value = 0
			filled.value = withTiming(1, { duration: tour, easing: Easing.linear })
		} else filled.value = current ? 1 : 0
	}, [current, tour, filled])

	const shape = useAnimatedStyle(() => {
		const far = Math.abs(scrollX.value / Math.max(1, width) - index)
		return { width: interpolate(far, [0, 1], [LONG, DOT], Extrapolation.CLAMP) }
	})
	const fill = useAnimatedStyle(() => ({ width: `${filled.value * 100}%` }))

	return (
		<Animated.View style={[styles.pip, shape]}>
			<Animated.View style={[styles.fill, fill]} />
		</Animated.View>
	)
}

const styles = StyleSheet.create({
	row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, height: 24 },
	pip: {
		height: DOT,
		borderRadius: DOT / 2,
		backgroundColor: 'rgba(255, 255, 255, 0.24)',
		overflow: 'hidden',
	},
	fill: { height: '100%', backgroundColor: STUDIO.accent },
})
