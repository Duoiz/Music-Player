/**
 * Every skin, running. A full-screen pager over the ready skins; after the
 * walkthrough it opens on the skin that was just built. Only the page in view
 * and its neighbours hold a canvas, and only the one in view moves.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
	AccessibilityInfo,
	LayoutChangeEvent,
	StyleSheet,
	Text,
	TouchableOpacity,
	View,
	type FlatList,
} from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, {
	FadeInDown,
	FadeInUp,
	interpolateColor,
	runOnJS,
	useAnimatedReaction,
	useAnimatedScrollHandler,
	useAnimatedStyle,
	useSharedValue,
	type SharedValue,
} from 'react-native-reanimated'
import { Confetti } from '../src/components/skinStudio/showcase/Confetti'
import { showcaseEntries, type Entry } from '../src/components/skinStudio/showcase/entries'
import { Pips } from '../src/components/skinStudio/showcase/Pips'
import { ShowcaseActions } from '../src/components/skinStudio/showcase/ShowcaseActions'
import { SkinPage } from '../src/components/skinStudio/showcase/SkinPage'
import { useStillness } from '../src/components/skinStudio/showcase/useStillness'
import { STUDIO } from '../src/components/studio/controls'
import { useCanvasSkinStore } from '../src/stores/canvasSkinStore'

/** how long the tour stays on a skin; longer on the one just built */
const DWELL = 4800
const FIRST_DWELL = 7000

export default function SkinShowcaseScreen() {
	const router = useRouter()
	const insets = useSafeAreaInsets()
	const { still, reading } = useStillness()
	const params = useLocalSearchParams<{ finished?: string }>()
	const finished = typeof params.finished === 'string' ? params.finished : undefined
	const saved = useCanvasSkinStore((s) => s.saved)
	const entries = useMemo(() => showcaseEntries(saved, finished), [saved, finished])

	const [stage, setStage] = useState({ width: 0, height: 0 })
	const [page, setPage] = useState(0)
	const current = Math.max(0, Math.min(entries.length - 1, page))
	const entry = entries[current]

	// nothing moves while another screen is on top
	const [focused, setFocused] = useState(true)
	useFocusEffect(
		useCallback(() => {
			setFocused(true)
			return () => setFocused(false)
		}, []),
	)

	const list = useRef<FlatList<Entry>>(null)
	const scrollX = useSharedValue(0)
	const onScroll = useAnimatedScrollHandler((e) => {
		scrollX.value = e.contentOffset.x
	})
	const { width } = stage
	// the page changes as soon as the next one is more than half in view
	useAnimatedReaction(
		() => (width > 0 ? Math.round(scrollX.value / width) : 0),
		(now, before) => {
			if (now !== before && before !== null) runOnJS(setPage)(now)
		},
		[width],
	)

	const show = useCallback(
		(index: number, glide: boolean) => {
			list.current?.scrollToOffset({ offset: index * width, animated: glide && !still })
			if (!glide || still) {
				scrollX.value = index * width
				setPage(index)
			}
		},
		[width, still, scrollX],
	)

	/** the pages whose skin is on screen */
	const [painted, setPainted] = useState<Record<string, boolean>>({})
	const onPainted = useCallback(
		(key: string, shown: boolean) =>
			setPainted((old) => (!!old[key] === shown ? old : { ...old, [key]: shown })),
		[],
	)
	const shownNow = !!entry && !!painted[entry.key]

	// the tour moves on by itself until someone touches the screen, and its clock
	// only starts once the skin in view can be seen
	const [touring, setTouring] = useState(true)
	const canTour = !still && !reading
	const dwell =
		touring && canTour && focused && width > 0 && shownNow ? (entry?.made ? FIRST_DWELL : DWELL) : 0
	const stopTour = useCallback(() => setTouring(false), [])
	useEffect(() => {
		if (!dwell || entries.length < 2) return
		const timer = setTimeout(() => {
			const next = (current + 1) % entries.length
			// going back to the start jumps, rather than rushing through every page
			show(next, next !== 0)
		}, dwell)
		return () => clearTimeout(timer)
	}, [dwell, current, entries.length, show])

	useEffect(() => {
		if (!entry) return
		AccessibilityInfo.announceForAccessibility(
			`${entry.made ? 'You made this. ' : ''}${entry.name}, skin ${current + 1} of ${entries.length}`,
		)
		// said once for each page
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [entry?.key])

	const close = () =>
		router.canGoBack() ? router.back() : router.replace('/(tabs)/themes' as Href)
	// goes back to a Studio already open underneath, or takes this screen's place
	const remix = () =>
		router.dismissTo(`/skin-studio?remix=${encodeURIComponent(entry.remix)}` as Href)

	const measure = (e: LayoutChangeEvent) => {
		const { width: w, height: h } = e.nativeEvent.layout
		setStage((old) => (old.width === w && old.height === h ? old : { width: w, height: h }))
	}

	const celebrate = !!entry?.made && !still && width > 0

	return (
		<View style={styles.screen}>
			<Backdrop entries={entries} scrollX={scrollX} width={width} />

			<Animated.View
				style={[styles.header, { paddingTop: insets.top + 8 }]}
				entering={still ? undefined : FadeInUp.duration(400)}
			>
				<TouchableOpacity
					style={styles.round}
					onPress={close}
					accessibilityRole="button"
					accessibilityLabel="Close"
				>
					<Ionicons name="close" size={22} color={STUDIO.text} />
				</TouchableOpacity>
				<View style={styles.heading}>
					<Text style={styles.headingText} accessibilityRole="header">
						Skin showcase
					</Text>
					<Text style={styles.count}>
						{current + 1} of {entries.length}
					</Text>
				</View>
				{canTour ? (
					<TouchableOpacity
						style={styles.round}
						onPress={() => setTouring((on) => !on)}
						accessibilityRole="button"
						accessibilityLabel={touring ? 'Pause the tour' : 'Play the tour'}
					>
						<Ionicons name={touring ? 'pause' : 'play'} size={19} color={STUDIO.accent} />
					</TouchableOpacity>
				) : (
					<View style={styles.spacer} />
				)}
			</Animated.View>

			<View style={styles.stage} onLayout={measure} onTouchStart={stopTour}>
				{width > 0 && stage.height > 0 && (
					<Animated.FlatList
						ref={list as never}
						data={entries}
						keyExtractor={(item: Entry) => item.key}
						horizontal
						pagingEnabled
						showsHorizontalScrollIndicator={false}
						onScroll={onScroll}
						scrollEventThrottle={16}
						onScrollBeginDrag={stopTour}
						getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
						initialNumToRender={2}
						maxToRenderPerBatch={2}
						windowSize={3}
						removeClippedSubviews={false}
						extraData={`${current}:${focused}:${still}:${shownNow}`}
						renderItem={({ item, index }: { item: Entry; index: number }) => (
							<SkinPage
								entry={item}
								index={index}
								width={width}
								height={stage.height}
								scrollX={scrollX}
								current={index === current}
								// the skin in view is painted first, then its neighbours
								near={index === current || (Math.abs(index - current) === 1 && (shownNow || !!painted[item.key]))}
								running={focused}
								still={still}
								onPainted={onPainted}
							/>
						)}
					/>
				)}
			</View>

			<Animated.View
				style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}
				entering={still ? undefined : FadeInDown.delay(200).springify().damping(16)}
			>
				<Pips
					entries={entries}
					current={current}
					scrollX={scrollX}
					width={width}
					tour={dwell}
					onPick={(index) => {
						stopTour()
						show(index, true)
					}}
				/>
				{entry && (
					<ShowcaseActions entry={entry} still={still} onTouched={stopTour} onRemix={remix} />
				)}
			</Animated.View>

			{celebrate && (
				<>
					<Confetti
						x={width / 2}
						y={stage.height * 0.35}
						count={44}
						reach={230}
						duration={1500}
						delay={450}
					/>
					<Confetti
						x={width * 0.12}
						y={stage.height * 0.7}
						count={20}
						reach={150}
						duration={1300}
						delay={900}
					/>
					<Confetti
						x={width * 0.88}
						y={stage.height * 0.6}
						count={20}
						reach={150}
						duration={1300}
						delay={1200}
					/>
				</>
			)}
		</View>
	)
}

/** a wash of the current skin's colour that blends into the next as you swipe */
function Backdrop({
	entries,
	scrollX,
	width,
}: {
	entries: Entry[]
	scrollX: SharedValue<number>
	width: number
}) {
	const colours = entries.map((e) => e.skin.bg.c1 ?? STUDIO.panel)
	// blending needs two stops, even with a single skin
	if (colours.length < 2) colours.push(colours[0] ?? STUDIO.panel)
	const stops = colours.map((_, i) => i)

	const tint = useAnimatedStyle(() => ({
		backgroundColor: interpolateColor(width > 0 ? scrollX.value / width : 0, stops, colours),
	}))

	return (
		<View pointerEvents="none" style={StyleSheet.absoluteFill}>
			<Animated.View style={[styles.tint, tint]} />
			<LinearGradient
				colors={['rgba(10, 15, 29, 0.15)', 'rgba(10, 15, 29, 0.7)', STUDIO.bg]}
				style={StyleSheet.absoluteFill}
			/>
		</View>
	)
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: STUDIO.bg },
	tint: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, opacity: 0.55 },
	header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingBottom: 6 },
	round: {
		width: 44,
		height: 44,
		borderRadius: 22,
		backgroundColor: STUDIO.panel,
		borderWidth: 1,
		borderColor: STUDIO.border,
		alignItems: 'center',
		justifyContent: 'center',
	},
	spacer: { width: 44 },
	heading: { flex: 1, alignItems: 'center' },
	headingText: { color: STUDIO.text, fontSize: 16, fontWeight: '800' },
	count: { color: STUDIO.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
	stage: { flex: 1 },
	footer: { gap: 10 },
})
