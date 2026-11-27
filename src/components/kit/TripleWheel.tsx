import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
	Extrapolation,
	SharedValue,
	interpolate,
	runOnJS,
	useAnimatedReaction,
	useAnimatedStyle,
	useSharedValue,
	withSpring,
} from 'react-native-reanimated'
import { useTheme } from '../ThemeProvider'
import { useHapticFeedback } from '../../hooks/useHapticFeedback'
import { clampIndex } from '../../utils/wheel'

const SPRING = { damping: 22, stiffness: 190, mass: 0.7 }

interface TripleWheelProps<T> {
	items: T[]
	keyOf: (item: T, index: number) => string
	renderItem: (item: T, focused: boolean) => React.ReactNode
	/** length of one slot along the wheel: height when vertical, width when horizontal */
	itemSize: number
	direction?: 'vertical' | 'horizontal'
	/** cross-axis length of the wheel; vertical wheels stretch to their parent */
	crossSize?: number
	/** controlled position; leave out to let the wheel keep its own */
	index?: number
	initialIndex?: number
	/** called when the listener turns the wheel, not when `index` moves it */
	onIndexChange?: (index: number) => void
	/** the centred item was tapped */
	onActivate?: (item: T, index: number) => void
	onLongPress?: (item: T, index: number) => void
	/** shows the position counter and step arrows */
	showCounter?: boolean
	label: string
}

function Slot({
	index,
	position,
	itemSize,
	horizontal,
	children,
}: {
	index: number
	position: SharedValue<number>
	itemSize: number
	horizontal: boolean
	children: React.ReactNode
}) {
	const style = useAnimatedStyle(() => {
		const offset = index - position.value
		const distance = Math.abs(offset)
		const travel = offset * itemSize
		const tilt = interpolate(offset, [-1.5, 0, 1.5], [horizontal ? -38 : 36, 0, horizontal ? 38 : -36], Extrapolation.CLAMP)
		return {
			opacity: interpolate(distance, [0, 1, 1.6], [1, 0.6, 0], Extrapolation.CLAMP),
			zIndex: Math.round(100 - distance * 10),
			transform: [
				{ perspective: 800 },
				horizontal ? { translateX: travel } : { translateY: travel },
				horizontal ? { rotateY: `${tilt}deg` } : { rotateX: `${tilt}deg` },
				{ scale: interpolate(distance, [0, 1, 2], [1, 0.86, 0.7], Extrapolation.CLAMP) },
			],
		}
	})

	return (
		<Animated.View
			style={[
				styles.slot,
				horizontal ? { width: itemSize, top: 0, bottom: 0 } : { height: itemSize, left: 0, right: 0 },
				style,
			]}
		>
			{children}
		</Animated.View>
	)
}

/**
 * A drum that only ever shows three items: the chosen one in the middle and its
 * two neighbours. Drag or flick to turn it, tap a neighbour to bring it
 * forward, tap the middle to use it. Only five items are mounted, so it stays
 * fast with thousands of songs.
 */
export function TripleWheel<T>({
	items,
	keyOf,
	renderItem,
	itemSize,
	direction = 'vertical',
	crossSize,
	index,
	initialIndex = 0,
	onIndexChange,
	onActivate,
	onLongPress,
	showCounter = false,
	label,
}: TripleWheelProps<T>) {
	const theme = useTheme()
	const haptic = useHapticFeedback()
	const horizontal = direction === 'horizontal'
	const count = items.length
	const start = clampIndex(index ?? initialIndex, count)

	const position = useSharedValue(start)
	const dragStart = useSharedValue(start)
	/** true while a finger (or its flick) is moving the wheel */
	const byHand = useSharedValue(false)
	const [center, setCenter] = useState(start)
	const centerRef = useRef(start)
	// kept in a ref so the movement watcher isn't re-created on every render
	const changeRef = useRef(onIndexChange)
	changeRef.current = onIndexChange
	const tick = haptic.selection

	/** The listener chose a new centre item. */
	const choose = useCallback(
		(next: number) => {
			const clamped = clampIndex(next, count)
			if (clamped === centerRef.current) return
			centerRef.current = clamped
			setCenter(clamped)
			tick()
			changeRef.current?.(clamped)
		},
		[count, tick]
	)

	// only report movement made by hand: reporting programmatic spins would let
	// two linked wheels (letters and songs) keep pushing each other
	useAnimatedReaction(
		() => Math.round(position.value),
		(next, previous) => {
			if (byHand.value && previous !== null && next !== previous) runOnJS(choose)(next)
		},
		[choose]
	)

	const spinTo = useCallback(
		(target: number) => {
			byHand.value = false
			// jump most of the way for distant targets so we don't spin through hundreds
			if (Math.abs(target - position.value) > 3) position.value = target > position.value ? target - 2 : target + 2
			position.value = withSpring(target, SPRING)
		},
		[byHand, position]
	)

	const turnTo = useCallback(
		(next: number) => {
			const target = clampIndex(next, count)
			choose(target)
			spinTo(target)
		},
		[count, choose, spinTo]
	)

	// follow a controlled index, and stay in range when the list shrinks
	useEffect(() => {
		const wanted = clampIndex(index ?? centerRef.current, count)
		if (wanted !== centerRef.current) {
			centerRef.current = wanted
			setCenter(wanted)
			spinTo(wanted)
		}
	}, [index, count, spinTo])

	const drag = Gesture.Pan()
		.onStart(() => {
			byHand.value = true
			dragStart.value = position.value
		})
		.onUpdate((event) => {
			const moved = (horizontal ? event.translationX : event.translationY) / itemSize
			position.value = Math.min(count - 0.65, Math.max(-0.35, dragStart.value - moved))
		})
		.onEnd((event) => {
			const velocity = (horizontal ? event.velocityX : event.velocityY) / itemSize
			// a flick carries the wheel further, up to a dozen slots
			const throwBy = Math.max(-12, Math.min(12, -velocity * 0.18))
			const target = Math.max(0, Math.min(count - 1, Math.round(position.value + throwBy)))
			position.value = withSpring(target, SPRING, (finished) => {
				if (finished) byHand.value = false
			})
		})
	// only claim the drag along the wheel's own axis
	const pan = horizontal ? drag.activeOffsetX([-8, 8]) : drag.activeOffsetY([-8, 8])

	if (count === 0) return null

	const shownCenter = Math.min(center, count - 1)
	const first = Math.max(0, shownCenter - 2)
	const visible = items.slice(first, shownCenter + 3)

	const wheel = (
		<GestureDetector gesture={pan}>
			<View
				style={[
					styles.wheel,
					horizontal
						? { height: crossSize ?? itemSize, width: '100%' }
						: { height: itemSize * 3, width: crossSize ?? '100%' },
				]}
				accessible
				accessibilityRole="adjustable"
				accessibilityLabel={`${label}, item ${shownCenter + 1} of ${count}`}
				accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
				onAccessibilityAction={(event) => {
					if (event.nativeEvent.actionName === 'increment') turnTo(shownCenter + 1)
					else if (event.nativeEvent.actionName === 'decrement') turnTo(shownCenter - 1)
					else onActivate?.(items[shownCenter], shownCenter)
				}}
			>
				{visible.map((item, offset) => {
					const itemIndex = first + offset
					const focused = itemIndex === shownCenter
					return (
						<Slot
							key={keyOf(item, itemIndex)}
							index={itemIndex}
							position={position}
							itemSize={itemSize}
							horizontal={horizontal}
						>
							<Pressable
								style={styles.press}
								onPress={() => (focused ? onActivate?.(item, itemIndex) : turnTo(itemIndex))}
								onLongPress={onLongPress ? () => onLongPress(item, itemIndex) : undefined}
								// far slots are invisible and must not steal taps
								disabled={Math.abs(itemIndex - shownCenter) > 1}
							>
								{renderItem(item, focused)}
							</Pressable>
						</Slot>
					)
				})}
			</View>
		</GestureDetector>
	)

	if (!showCounter) return wheel

	return (
		<View style={styles.withCounter}>
			{wheel}
			<View style={styles.counterRow}>
				<Pressable
					onPress={() => turnTo(shownCenter - 1)}
					hitSlop={10}
					accessibilityLabel="Previous"
					style={styles.step}
				>
					<Ionicons name={horizontal ? 'chevron-back' : 'chevron-up'} size={20} color={theme.colors.textPrimary} />
				</Pressable>
				<Text style={[styles.counter, { color: theme.colors.textSecondary }]}>
					{shownCenter + 1} of {count.toLocaleString()}
				</Text>
				<Pressable
					onPress={() => turnTo(shownCenter + 1)}
					hitSlop={10}
					accessibilityLabel="Next"
					style={styles.step}
				>
					<Ionicons name={horizontal ? 'chevron-forward' : 'chevron-down'} size={20} color={theme.colors.textPrimary} />
				</Pressable>
			</View>
		</View>
	)
}

interface FittedWheelProps<T> extends Omit<TripleWheelProps<T>, 'itemSize' | 'direction'> {
	/** tallest a slot may be; it shrinks to fit shorter screens */
	maxItemSize: number
}

/** A vertical wheel that sizes its three slots to the space it is given. */
export function FittedWheel<T>({ maxItemSize, ...props }: FittedWheelProps<T>) {
	const [room, setRoom] = useState(0)
	const counterSpace = props.showCounter ? 38 : 0
	const itemSize = Math.max(52, Math.min(maxItemSize, Math.floor((room - counterSpace) / 3)))

	return (
		<View style={styles.fitted} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
			{room > 0 && <TripleWheel {...props} itemSize={itemSize} />}
		</View>
	)
}

const styles = StyleSheet.create({
	wheel: { overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
	slot: { position: 'absolute', justifyContent: 'center' },
	press: { flex: 1, justifyContent: 'center', padding: 4 },
	withCounter: { alignItems: 'stretch', gap: 6 },
	counterRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 18 },
	step: { width: 44, height: 32, alignItems: 'center', justifyContent: 'center' },
	counter: { fontSize: 13, fontVariant: ['tabular-nums'], minWidth: 90, textAlign: 'center' },
	fitted: { flex: 1, justifyContent: 'center' },
})
