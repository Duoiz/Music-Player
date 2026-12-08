/** The one fat slider a chosen property tile brings up. */
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'
import { BOUNCE, buzz, throttle } from '../feel'
import type { Dial } from '../panels/common'

export const SLIDER_HEIGHT = 52

export function BigSlider({ dial, allowed }: { dial: Dial; allowed: () => boolean }) {
	const [width, setWidth] = useState(0)
	/** the value under the finger, shown at once while the skin catches up */
	const [held, setHeld] = useState<number | null>(null)
	const enter = useSharedValue(0)

	useEffect(() => {
		enter.value = 0
		enter.value = withSpring(1, BOUNCE)
	}, [enter, dial.prop])

	// the gesture outlives renders, so it reads the newest dial and width from here
	const latest = useRef({ dial, width, allowed })
	latest.current = { dial, width, allowed }

	/** the drag in progress; null between drags */
	const drag = useRef<{ live: ReturnType<typeof throttle<number>>; last: number } | null>(null)

	const gesture = useMemo(() => {
		const move = (x: number) => {
			const { dial: now, width: wide } = latest.current
			const going = drag.current
			if (!going || wide <= 0) return
			const at = Math.max(0, Math.min(1, x / wide))
			const stepped = Math.round((now.min + at * (now.max - now.min)) / now.step) * now.step
			const value = Math.max(now.min, Math.min(now.max, Number(stepped.toFixed(4))))
			if (value === going.last) return
			going.last = value
			setHeld(value)
			going.live.push(value)
		}
		// state lives in refs: gesture callbacks keep copies of plain local variables
		return Gesture.Pan()
			.runOnJS(true)
			.minDistance(0)
			.onBegin((e) => {
				if (!latest.current.allowed()) return
				latest.current.dial.begin?.()
				drag.current = {
					live: throttle((v: number) => latest.current.dial.change(v), 50),
					last: latest.current.dial.at,
				}
				move(e.x)
			})
			.onUpdate((e) => move(e.x))
			.onFinalize(() => {
				if (!drag.current) return
				drag.current.live.flush()
				drag.current = null
				buzz.tick()
				setHeld(null)
				latest.current.dial.done?.()
			})
	}, [])

	const style = useAnimatedStyle(() => ({
		opacity: enter.value,
		transform: [{ translateY: (1 - enter.value) * 24 }],
	}))

	const value = held ?? dial.at
	const share = Math.max(0, Math.min(1, (value - dial.min) / (dial.max - dial.min)))
	const text = dial.format ? dial.format(value) : String(Math.round(value * 10) / 10)
	const nudge = (direction: 1 | -1) => {
		if (!allowed()) return
		const next = Math.max(dial.min, Math.min(dial.max, dial.at + direction * dial.step))
		dial.begin?.()
		dial.change(Number(next.toFixed(4)))
		dial.done?.()
	}

	return (
		<Animated.View style={style}>
			<GestureDetector gesture={gesture}>
				<View
					style={styles.track}
					collapsable={false}
					onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
					accessible
					accessibilityRole="adjustable"
					accessibilityLabel={dial.label}
					accessibilityValue={{ text }}
					accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
					onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
				>
					<View style={[styles.fill, { width: `${share * 100}%` }]} />
					<View style={styles.words} pointerEvents="none">
						<Text style={styles.label}>{dial.label}</Text>
						<Text style={styles.value}>{text}</Text>
					</View>
					<View
						pointerEvents="none"
						style={[styles.grip, { left: Math.max(4, Math.min(width - 8, share * width - 2)) }]}
					/>
				</View>
			</GestureDetector>
		</Animated.View>
	)
}

const styles = StyleSheet.create({
	track: {
		height: SLIDER_HEIGHT,
		borderRadius: SLIDER_HEIGHT / 2,
		backgroundColor: STUDIO.panelAlt,
		overflow: 'hidden',
		justifyContent: 'center',
	},
	fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(56, 225, 255, 0.38)' },
	words: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 22 },
	label: { color: STUDIO.text, fontSize: 13, fontWeight: '700' },
	value: { color: STUDIO.text, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
	grip: { position: 'absolute', top: 10, bottom: 10, width: 4, borderRadius: 2, backgroundColor: '#FFFFFF' },
})
