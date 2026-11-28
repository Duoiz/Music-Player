import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
	cancelAnimation,
	runOnJS,
	useAnimatedReaction,
	useAnimatedStyle,
	useSharedValue,
	withSpring,
	withTiming,
	type SharedValue,
} from 'react-native-reanimated'
import type { Track } from '../../types'
import { useSkin, useTheme } from '../ThemeProvider'
import { formatTime } from '../../utils/formatTime'
import { composite, withAlpha } from '../../utils/color'
import { MAX_FLICK, SIDE_CARDS, cardPose, nearestSlot, snapTarget, visibleSlots, wrapIndex } from '../../utils/carousel'
import { useVisualizerLifecycleStore } from '../../stores/visualizerLifecycleStore'
import { AlbumBeatVisualizer } from '../AlbumBeatVisualizer'

const CARD_WIDTH = 190
const CARD_HEIGHT = 250
/** finger travel that moves the drum by one card */
const POINTS_PER_CARD = 105
const SPRING = { damping: 22, stiffness: 210, mass: 0.7 }
/** close enough to its resting place to count as chosen */
const SETTLED = 0.04

interface GlassCylinderCarouselProps {
	queue: Track[]
	currentTrack: Track | null
	onSelectTrack: (track: Track) => void
	artworkColor?: string
	/** stage width; the screen width when omitted */
	width?: number
}

/**
 * 3D "See Through the Glass" Cylindrical Drum Carousel.
 *
 * Translucent track cards arranged on a drum. At rest only the front card shows
 * (unless the theme keeps its neighbours visible); dragging or flicking reveals
 * the drum, and the song changes once it settles.
 *
 * Everything that moves runs on the UI thread. Only a handful of cards around
 * the front one exist at any time, however long the queue is, and the player is
 * told about a new song only after the animation has landed.
 */
export function GlassCylinderCarousel({
	queue,
	currentTrack,
	onSelectTrack,
	artworkColor,
	width,
}: GlassCylinderCarouselProps) {
	const theme = useTheme()
	const window = useWindowDimensions()
	const stageWidth = width ?? window.width
	const { cardScale, spread, neighbors, cardOpacity } = theme.look.carousel
	const cardWidth = Math.round(CARD_WIDTH * cardScale)
	const cardHeight = Math.round(CARD_HEIGHT * cardScale)

	const tracks = useMemo(
		() => (queue.length > 0 ? queue : currentTrack ? [currentTrack] : []),
		[queue, currentTrack]
	)
	const length = tracks.length
	const currentIndex = Math.max(0, tracks.findIndex((t) => t.id === currentTrack?.id))

	/** where the drum is, in cards; whole numbers are resting places */
	const position = useSharedValue(currentIndex)
	/** 0 at rest, 1 while the drum is being turned */
	const reveal = useSharedValue(0)
	const held = useSharedValue(false)
	const startPosition = useSharedValue(currentIndex)
	/** the card the drum is travelling to after a release */
	const pending = useSharedValue<number | null>(null)
	const shownCenter = useSharedValue(currentIndex)
	const [center, setCenter] = useState(currentIndex)

	// callbacks fired from gestures must see the latest songs, not first-render ones
	const latest = useRef({ tracks, currentTrack, onSelectTrack })
	latest.current = { tracks, currentTrack, onSelectTrack }

	// the beat visualizer rests while the drum turns, leaving the frames to the drum
	const restingVisualizer = useRef(false)
	const setBusy = useCallback((busy: boolean) => {
		// only wake it if the drum put it to sleep: the app also pauses it in the background
		if (busy === restingVisualizer.current) return
		restingVisualizer.current = busy
		useVisualizerLifecycleStore.getState().setSuspended(busy)
	}, [])
	useEffect(() => () => setBusy(false), [setBusy])

	const passCard = useCallback((slot: number, byFinger: boolean) => {
		setCenter(slot)
		if (byFinger) Haptics.selectionAsync().catch(() => {})
	}, [])

	const commit = useCallback(
		(slot: number) => {
			setBusy(false)
			const { tracks: list, currentTrack: playing, onSelectTrack: select } = latest.current
			const chosen = list[wrapIndex(slot, list.length)]
			if (chosen && chosen.id !== playing?.id) {
				Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
				select(chosen)
			}
		},
		[setBusy]
	)

	// Follow songs changed elsewhere (buttons, notification, the end of a song).
	// A reordered or new queue moves straight there; a new song turns the drum.
	const lastQueue = useRef(queue)
	useLayoutEffect(() => {
		const reordered = lastQueue.current !== queue
		lastQueue.current = queue
		if (length === 0 || held.value) return
		// a card the listener just flicked to wins over a change that lands meanwhile
		if (!reordered && pending.value !== null) return
		const target = nearestSlot(position.value, currentIndex, length)
		pending.value = null
		if (reordered) {
			cancelAnimation(position)
			position.value = target
			shownCenter.value = target
			setCenter(target)
			reveal.value = withTiming(0, { duration: 150 })
			setBusy(false)
		} else if (Math.abs(target - position.value) > SETTLED) {
			// start close by when the song is far off, instead of spinning past dozens of cards
			const away = target - position.value
			if (Math.abs(away) > MAX_FLICK) position.value = target - Math.sign(away) * 2
			position.value = withSpring(target, SPRING)
		}
	}, [queue, currentIndex, length, held, pending, position, reveal, shownCenter, setBusy])

	useAnimatedReaction(
		() => ({ at: position.value, goal: pending.value }),
		({ at, goal }) => {
			const rounded = Math.round(at)
			if (rounded !== shownCenter.value) {
				shownCenter.value = rounded
				runOnJS(passCard)(rounded, held.value)
			}
			if (goal !== null && !held.value && Math.abs(at - goal) < SETTLED) {
				pending.value = null
				reveal.value = withTiming(0, { duration: 220 })
				runOnJS(commit)(goal)
			}
		}
	)

	const gesture = useMemo(() => {
		const pan = Gesture.Pan()
			.enabled(length > 1)
			.activeOffsetX([-8, 8])
			.failOffsetY([-28, 28])
			.onStart(() => {
				cancelAnimation(position)
				held.value = true
				pending.value = null
				startPosition.value = position.value
				reveal.value = withTiming(1, { duration: 140 })
				runOnJS(setBusy)(true)
			})
			.onUpdate((e) => {
				position.value = startPosition.value - e.translationX / POINTS_PER_CARD
			})
			.onFinalize((e, success) => {
				if (!held.value) return
				held.value = false
				const from = Math.round(startPosition.value)
				const velocity = -e.velocityX / POINTS_PER_CARD
				const target = success ? snapTarget(position.value, velocity, from) : from
				position.value = withSpring(target, { ...SPRING, velocity: success ? velocity : 0 })
				pending.value = target
			})

		// with the neighbours always on show, tapping one brings it to the front
		const tap = Gesture.Tap()
			.enabled(length > 1 && neighbors === 'always')
			.onEnd((e, success) => {
				const fromMiddle = e.x - stageWidth / 2
				if (!success || Math.abs(fromMiddle) < cardWidth / 2) return
				const target = Math.round(position.value) + (fromMiddle > 0 ? 1 : -1)
				position.value = withSpring(target, SPRING)
				pending.value = target
			})

		return Gesture.Race(pan, tap)
	}, [length, neighbors, stageWidth, cardWidth, position, reveal, held, pending, startPosition, setBusy])

	const slots = useMemo(() => visibleSlots(center, length), [center, length])

	// have the next covers ready before they swing into view
	useEffect(() => {
		if (length === 0) return
		const covers: string[] = []
		for (let s = center - SIDE_CARDS - 2; s <= center + SIDE_CARDS + 2; s++) {
			const art = tracks[wrapIndex(s, length)]?.artwork
			if (art && art.startsWith('http')) covers.push(art)
		}
		if (covers.length > 0) Image.prefetch(covers, 'memory-disk').catch(() => {})
	}, [center, length, tracks])

	const colors = theme.colors.sceneColors ?? theme.colors.accentGradient
	const visualizerColor = artworkColor || colors[wrapIndex(currentIndex, colors.length)]

	const visualizerStyle = useAnimatedStyle(() => ({ opacity: 1 - reveal.value }))

	return (
		<GestureDetector gesture={gesture}>
			<View
				style={[styles.stage, { width: stageWidth, height: cardHeight + 40 }]}
				accessible
				accessibilityLabel={`${currentTrack?.title ?? 'No song'}. Swipe left or right to change song`}
				collapsable={false}
			>
				{/* Beat visualizer around the front card */}
				<Animated.View
					style={[styles.visualizerAnchor, { width: cardWidth, height: cardHeight }, visualizerStyle]}
					pointerEvents="none"
				>
					<AlbumBeatVisualizer
						albumWidth={cardWidth}
						albumHeight={cardHeight}
						albumBorderRadius={Math.min(theme.metrics.borderRadiusLarge, 32)}
						artworkColor={visualizerColor}
						isCircle={false}
					/>
				</Animated.View>

				{slots.map((slot) => {
					const index = wrapIndex(slot, length)
					const track = tracks[index]
					return (
						<CylinderCard
							key={slot}
							slot={slot}
							track={track}
							tint={colors[index % colors.length]}
							position={position}
							reveal={reveal}
							spread={spread}
							alwaysShowNeighbors={neighbors === 'always'}
							width={cardWidth}
							height={cardHeight}
							opacity={cardOpacity}
						/>
					)
				})}
			</View>
		</GestureDetector>
	)
}

interface CylinderCardProps {
	slot: number
	track: Track
	tint: string
	position: SharedValue<number>
	reveal: SharedValue<number>
	spread: number
	alwaysShowNeighbors: boolean
	width: number
	height: number
	opacity: number
}

const CylinderCard = React.memo(function CylinderCard({
	slot,
	track,
	tint,
	position,
	reveal,
	spread,
	alwaysShowNeighbors,
	width,
	height,
	opacity,
}: CylinderCardProps) {
	const theme = useTheme()
	const skin = useSkin()
	const material = theme.look.material

	const animatedStyle = useAnimatedStyle(() => {
		const offset = slot - position.value
		const distance = Math.abs(offset)
		const pose = cardPose(offset, spread, width)

		const resting = alwaysShowNeighbors
			? distance <= 1
				? 1 - distance * 0.42
				: Math.max(0, 0.58 * (2 - distance))
			: Math.max(0, 1 - distance)
		// fade at the far edge so cards never pop in or out
		const turning = (0.35 + 0.65 * pose.facing) * Math.max(0, Math.min(1, SIDE_CARDS + 0.5 - distance))

		return {
			opacity: resting * (1 - reveal.value) + turning * reveal.value,
			zIndex: Math.round(pose.facing * 100),
			transform: [
				{ perspective: 900 },
				{ translateX: pose.translateX },
				{ scale: pose.scale },
				{ rotateY: `${pose.rotateY}deg` },
			],
		}
	})

	// glass is drawn with plain gradients: a live blur on every moving card is what made this stutter
	const surface =
		material === 'liquid' || (skin.isLight && material !== 'soft')
			? '#FFFFFF'
			: composite(theme.colors.cardGradient[0], theme.colors.backgroundGradient[0])
	const rim =
		material === 'neon' || material === 'brass'
			? withAlpha(theme.colors.accentPrimary, 0.65)
			: material === 'liquid' || material === 'gloss' || skin.isLight
				? 'rgba(255, 255, 255, 0.95)'
				: 'rgba(255, 255, 255, 0.22)'
	const radius = Math.min(theme.metrics.borderRadiusLarge, 32)
	const art = width - 32

	return (
		<Animated.View style={[styles.cardWrapper, { width, height }, animatedStyle]} pointerEvents="none">
			<View
				style={[
					styles.cardBody,
					{
						width,
						height,
						borderRadius: radius,
						borderColor: rim,
						backgroundColor: withAlpha(surface, material === 'soft' ? Math.max(opacity, 0.9) : opacity),
						boxShadow: skin.card.boxShadow ?? '0px 10px 22px rgba(10, 8, 30, 0.28)',
					},
				]}
			>
				{/* colour of the card, bleeding through the glass */}
				<LinearGradient
					colors={[withAlpha(tint, 0.34), withAlpha(tint, 0.04), withAlpha(tint, 0.2)]}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
				/>
				{skin.card.sheen && (
					<LinearGradient
						colors={skin.card.sheen}
						style={[styles.sheen, { borderTopLeftRadius: radius, borderTopRightRadius: radius }]}
					/>
				)}

				<View
					style={[
						styles.art,
						{
							width: art,
							height: art,
							borderRadius: Math.max(4, radius - 8),
							backgroundColor: withAlpha(tint, 0.9),
							borderColor: rim,
						},
					]}
				>
					{track.artwork ? (
						<Image
							source={{ uri: track.artwork }}
							style={StyleSheet.absoluteFill}
							contentFit="cover"
							cachePolicy="memory-disk"
							recyclingKey={track.id}
						/>
					) : (
						<Ionicons name="musical-notes" size={44} color="#FFFFFF" />
					)}
					{track.duration > 0 && (
						<View style={styles.duration}>
							<Text style={styles.durationText}>{formatTime(track.duration)}</Text>
						</View>
					)}
				</View>

				<View>
					<Text
						style={[styles.title, { color: theme.colors.textPrimary, fontFamily: theme.typography.fontFamily }]}
						numberOfLines={1}
					>
						{track.title || 'Untitled'}
					</Text>
					<Text
						style={[styles.artist, { color: theme.colors.textSecondary, fontFamily: theme.typography.fontFamily }]}
						numberOfLines={1}
					>
						{track.artist || 'Unknown Artist'}
					</Text>
				</View>
			</View>
		</Animated.View>
	)
})

const styles = StyleSheet.create({
	stage: {
		justifyContent: 'center',
		alignItems: 'center',
		overflow: 'visible',
	},
	visualizerAnchor: {
		position: 'absolute',
		justifyContent: 'center',
		alignItems: 'center',
		overflow: 'visible',
		zIndex: 10,
	},
	cardWrapper: {
		position: 'absolute',
		justifyContent: 'center',
		alignItems: 'center',
	},
	cardBody: {
		padding: 15,
		justifyContent: 'space-between',
		overflow: 'hidden',
		borderWidth: 1.2,
	},
	sheen: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
		height: '45%',
	},
	art: {
		justifyContent: 'center',
		alignItems: 'center',
		overflow: 'hidden',
		borderWidth: 1,
	},
	duration: {
		position: 'absolute',
		right: 7,
		bottom: 7,
		paddingHorizontal: 7,
		paddingVertical: 2,
		borderRadius: 9,
		backgroundColor: 'rgba(0, 0, 0, 0.55)',
	},
	durationText: {
		color: '#FFFFFF',
		fontSize: 10,
		fontWeight: '600',
	},
	title: {
		fontSize: 15,
		fontWeight: '700',
		letterSpacing: -0.2,
	},
	artist: {
		fontSize: 12,
		fontWeight: '500',
		marginTop: 1,
	},
})
