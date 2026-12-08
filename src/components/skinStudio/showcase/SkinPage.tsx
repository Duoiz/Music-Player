/** One page of the showcase: a skin running, with its name and character underneath. */
import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import Animated, {
	Extrapolation,
	ZoomIn,
	interpolate,
	useAnimatedStyle,
	useSharedValue,
	withDelay,
	withTiming,
	type SharedValue,
} from 'react-native-reanimated'
import { SkinCanvas } from '../../../canvas/SkinCanvas'
import { CANVAS } from '../../../canvas/types'
import { STUDIO } from '../../studio/controls'
import type { Entry } from './entries'
import { RevealName } from './RevealName'

/** room kept under the skin for its name and character */
const WORDS_HEIGHT = 108
const FRAME = 6

export function SkinPage({
	entry,
	index,
	width,
	height,
	scrollX,
	current,
	near,
	running,
	still,
	onPainted,
}: {
	entry: Entry
	index: number
	width: number
	height: number
	scrollX: SharedValue<number>
	/** the page being looked at */
	current: boolean
	/** this page or a neighbour: only these hold a canvas */
	near: boolean
	/** false while the screen is covered */
	running: boolean
	still: boolean
	/** told when this page's skin appears, and again when its canvas is let go */
	onPainted: (key: string, painted: boolean) => void
}) {
	const roomHigh = Math.max(120, height - WORDS_HEIGHT - FRAME * 2 - 12)
	const roomWide = Math.max(80, width - 72)
	const skinWidth = Math.floor(Math.min(roomWide, (roomHigh * CANVAS.width) / CANVAS.height))
	const skinHeight = Math.floor((skinWidth * CANVAS.height) / CANVAS.width)

	const [painted, setPainted] = useState(false)
	const prepared = useCallback(() => setPainted(true), [])
	useEffect(() => {
		if (!near) setPainted(false)
	}, [near])
	useEffect(() => {
		onPainted(entry.key, painted && near)
	}, [entry.key, painted, near, onPainted])
	useEffect(() => () => onPainted(entry.key, false), [entry.key, onPainted])

	const reveal = useSharedValue(0)
	useEffect(() => {
		reveal.value = current
			? withDelay(80, withTiming(1, { duration: 750 }))
			: // kept until the page is out of sight
				withDelay(420, withTiming(0, { duration: 1 }))
	}, [current, reveal])

	/** 0 when centred, 1 once a whole page has gone past to the left, -1 for the next one along */
	// each style passes scrollX.value in itself, so Reanimated sees that it depends on it
	const away = (scrolled: number) => {
		'worklet'
		return Math.max(-1, Math.min(1, scrolled / width - index))
	}

	// the skin lags behind the page, leaning away and shrinking
	const device = useAnimatedStyle(() => {
		const d = away(scrollX.value)
		const far = Math.abs(d)
		if (still) return { opacity: 1 - far * 0.5, transform: [] }
		return {
			opacity: 1 - far * 0.55,
			transform: [
				{ perspective: 900 },
				{ translateX: d * width * 0.24 },
				{ rotateY: `${d * 38}deg` },
				{ rotateZ: `${d * -4}deg` },
				{ scale: 1 - far * 0.22 },
			],
		}
	})
	// the words run ahead of it
	const nameSlide = useAnimatedStyle(() => {
		const d = away(scrollX.value)
		return {
			opacity: interpolate(Math.abs(d), [0, 0.6], [1, 0], Extrapolation.CLAMP),
			transform: [{ translateX: still ? 0 : -d * width * 0.35 }],
		}
	})
	const vibeSlide = useAnimatedStyle(() => {
		const d = away(scrollX.value)
		return {
			opacity: interpolate(Math.abs(d), [0, 0.5], [1, 0], Extrapolation.CLAMP),
			transform: [{ translateX: still ? 0 : -d * width * 0.7 }],
		}
	})
	const vibeRise = useAnimatedStyle(() => {
		const k = still ? 1 : Math.max(0, (reveal.value - 0.45) / 0.55)
		return { opacity: k, transform: [{ translateY: (1 - k) * 14 }, { scale: 0.85 + 0.15 * k }] }
	})

	return (
		<View
			style={[styles.page, { width, height }]}
			// pages off to the side are not read out
			accessibilityElementsHidden={!current}
			importantForAccessibility={current ? 'auto' : 'no-hide-descendants'}
		>
			<Animated.View
				style={[styles.device, entry.made && styles.deviceMade, device]}
				accessible
				accessibilityRole="image"
				accessibilityLabel={`${entry.name}, playing a demo song`}
			>
				<View
					style={[
						styles.screen,
						{
							width: skinWidth,
							height: skinHeight,
							backgroundColor: entry.skin.bg.c1 ?? STUDIO.panel,
						},
					]}
				>
					{near && (
						<SkinCanvas
							skin={entry.skin}
							width={skinWidth}
							height={skinHeight}
							source="demo"
							active={current && running}
							onPrepared={prepared}
						/>
					)}
					{!painted && (
						<View style={styles.painting} pointerEvents="none">
							<ActivityIndicator size="large" color={STUDIO.accent} />
						</View>
					)}
				</View>
				{entry.made && current && (
					<Animated.View
						style={styles.ribbon}
						entering={still ? undefined : ZoomIn.delay(550).springify().damping(9)}
					>
						<Ionicons name="star" size={15} color={STUDIO.onAccent} />
						<Text style={styles.ribbonText}>You made this</Text>
					</Animated.View>
				)}
			</Animated.View>

			<View
				style={styles.words}
				accessible
				accessibilityRole="header"
				accessibilityLabel={`${entry.name}. ${entry.vibe}.${entry.made ? ' You made this.' : ''}`}
			>
				<Animated.View style={nameSlide}>
					<RevealName name={entry.name} reveal={reveal} still={still} />
				</Animated.View>
				<Animated.View style={vibeSlide}>
					<Animated.View style={[styles.vibe, vibeRise]}>
						<Text style={styles.vibeText} numberOfLines={1}>
							{entry.vibe}
						</Text>
					</Animated.View>
				</Animated.View>
			</View>
		</View>
	)
}

const styles = StyleSheet.create({
	page: { alignItems: 'center', justifyContent: 'center' },
	device: {
		padding: FRAME,
		borderRadius: 30,
		borderWidth: 1,
		borderColor: 'rgba(255, 255, 255, 0.18)',
		backgroundColor: STUDIO.panel,
		boxShadow: '0px 18px 44px rgba(0, 0, 0, 0.6)',
	},
	deviceMade: { borderColor: STUDIO.accent, boxShadow: '0px 0px 40px rgba(56, 225, 255, 0.4)' },
	screen: { borderRadius: 24, overflow: 'hidden' },
	painting: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
	ribbon: {
		position: 'absolute',
		top: -12,
		alignSelf: 'center',
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		paddingHorizontal: 14,
		paddingVertical: 7,
		borderRadius: 14,
		backgroundColor: STUDIO.accent,
		boxShadow: '0px 6px 18px rgba(0, 0, 0, 0.5)',
	},
	ribbonText: { color: STUDIO.onAccent, fontSize: 13, fontWeight: '800' },
	words: {
		height: WORDS_HEIGHT,
		alignItems: 'center',
		justifyContent: 'center',
		gap: 8,
		paddingHorizontal: 16,
	},
	vibe: {
		paddingHorizontal: 14,
		paddingVertical: 5,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: 'rgba(56, 225, 255, 0.45)',
		backgroundColor: 'rgba(56, 225, 255, 0.1)',
	},
	vibeText: {
		color: STUDIO.accent,
		fontSize: 15,
		fontFamily: 'Rajdhani_700Bold',
		letterSpacing: 1,
	},
})
