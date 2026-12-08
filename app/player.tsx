import React, { useCallback, useEffect, useState } from 'react'
import { Ionicons } from '@expo/vector-icons'
import {
	StyleSheet,
	Text,
	TouchableOpacity,
	View,
	Dimensions,
} from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { Image } from 'expo-image'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { useSkin, useTheme } from '../src/components/ThemeProvider'
import { GlassCard } from '../src/components/GlassCard'
import { ProgressBar } from '../src/components/ProgressBar'
import { VolumeSlider } from '../src/components/VolumeSlider'
import { ThemeBackdrop } from '../src/components/backdrop/ThemeBackdrop'
import { LiquidBackdrop, MaybeLiquidGlass, useLiquidGlassEnabled } from '../src/components/glass/LiquidGlass'
import { VinylAlbumArt } from '../src/components/skeuo/VinylAlbumArt'
import { RotaryVolumeKnob } from '../src/components/skeuo/RotaryVolumeKnob'
import { SteampunkCogVolume } from '../src/components/skeuo/SteampunkCogVolume'
import { NeumorphicPlayButton } from '../src/components/controls/NeumorphicPlayButton'
import { GlassCylinderCarousel } from '../src/components/glass/GlassCylinderCarousel'
import { SideBeatPulse } from '../src/components/SideBeatPulse'
import { usePlayerStore } from '../src/stores/playerStore'
import { useHapticFeedback } from '../src/hooks/useHapticFeedback'
import { useAudioReactivity } from '../src/hooks/useAudioReactivity'
import { AlbumBeatVisualizer } from '../src/components/AlbumBeatVisualizer'
import { useAlbumGeometry } from '../src/hooks/useAlbumGeometry'
import { CanvasPlayer } from '../src/components/canvasPlayer/CanvasPlayer'
import { useWornSkin } from '../src/stores/canvasSkinStore'
import Animated from 'react-native-reanimated'
import { extractImageColors } from '../src/utils/imageColors'
import { withAlpha } from '../src/utils/color'
import type { RepeatMode } from '../src/types'

const { width: SCREEN_WIDTH } = Dimensions.get('window')
const ALBUM_ART_SIZE = SCREEN_WIDTH - 80

/** Now playing: the layered skin being worn, or else the themed player. */
export default function PlayerScreen() {
	const router = useRouter()
	const worn = useWornSkin()
	const close = useCallback(() => router.back(), [router])
	const edit = useCallback(() => router.push('/skin-studio'), [router])
	if (worn) return <CanvasPlayer skin={worn} onClose={close} onEdit={edit} />
	return <ThemedPlayer />
}

/**
 * Full-screen Now Playing modal.
 * Album art, song info, seekable progress bar, controls,
 * volume slider, shuffle/repeat toggles.
 */
function ThemedPlayer() {
	const theme = useTheme()
	const skin = useSkin()
	const liquidGlassEnabled = useLiquidGlassEnabled()
	const router = useRouter()
	const haptic = useHapticFeedback()

	const currentTrack = usePlayerStore((s) => s.currentTrack)
	const queue = usePlayerStore((s) => s.queue)
	const isPlaying = usePlayerStore((s) => s.isPlaying)
	const repeatMode = usePlayerStore((s) => s.repeatMode)
	const shuffleEnabled = usePlayerStore((s) => s.shuffleEnabled)
	const playTrack = usePlayerStore((s) => s.play)
	const play = usePlayerStore((s) => s.resume)
	const pause = usePlayerStore((s) => s.pause)
	const next = usePlayerStore((s) => s.next)
	const previous = usePlayerStore((s) => s.previous)
	const setRepeatMode = usePlayerStore((s) => s.setRepeatMode)
	const toggleShuffle = usePlayerStore((s) => s.toggleShuffle)

	/** background colours taken from the current cover, when the theme wants them */
	const [albumColors, setAlbumColors] = useState<string[] | null>(null)
	const [albumBox, setAlbumBox] = useState({ width: 0, height: 0, borderRadius: 0 })
	const albumGeometry = useAlbumGeometry()

	// Audio-reactive visual layer
	const reactivity = theme.widgets.audioReactivity
	const { glowAnimatedStyle, scaleAnimatedStyle, wobbleAnimatedStyle } = useAudioReactivity(reactivity)
	const reacts = (target: typeof reactivity.target) => reactivity.enabled && reactivity.target === target

	const artworkWidget = theme.widgets.artworkDisplay
	const volumeWidget = theme.widgets.volumeControl
	const buttonWidget = theme.widgets.playButton
	const albumTint = theme.look.backdrop.albumTint

	useEffect(() => {
		const artwork = currentTrack?.artwork
		if (!albumTint || !artwork) {
			setAlbumColors(null)
			return
		}
		// a slow answer for a song that has been skipped must not repaint the screen
		let stale = false
		extractImageColors(artwork).then((colors) => {
			if (!stale) setAlbumColors([colors.primary, colors.secondary, colors.background])
		})
		return () => {
			stale = true
		}
	}, [currentTrack?.artwork, albumTint])

	const bgColors = albumColors ?? theme.colors.backgroundGradient

	const handlePlayPause = useCallback(() => {
		haptic.medium()
		isPlaying ? pause() : play()
	}, [isPlaying, play, pause, haptic])

	const handleNext = useCallback(() => {
		haptic.light()
		next()
	}, [next, haptic])

	const handlePrevious = useCallback(() => {
		haptic.light()
		previous()
	}, [previous, haptic])

	const handleRepeat = useCallback(() => {
		haptic.selection()
		const modes: RepeatMode[] = ['off', 'all', 'one']
		const currentIndex = modes.indexOf(repeatMode)
		const nextMode = modes[(currentIndex + 1) % modes.length]
		setRepeatMode(nextMode)
	}, [repeatMode, setRepeatMode, haptic])

	const handleShuffle = useCallback(() => {
		haptic.selection()
		toggleShuffle()
	}, [toggleShuffle, haptic])

	const repeatOpacity = repeatMode === 'off' ? 0.4 : 1.0
	const playSize = theme.look.buttons.playSize
	// five buttons must fit across the screen even with a large play button
	const sideSize = playSize > 84 ? 50 : 56

	return (
		<LinearGradient
			colors={bgColors as [string, string, ...string[]]}
			start={{ x: 0, y: 0 }}
			end={{ x: 0.5, y: 1 }}
			style={styles.container}
		>
			{/* liquid glass themes draw their own wallpaper below */}
			{!theme.liquidGlass && <ThemeBackdrop strength={albumColors ? 0.6 : 0.75} />}
			{/* keeps text readable when a cover is very bright or very dark */}
			{!theme.liquidGlass && albumColors && (
				<LinearGradient
					colors={[
						'transparent',
						withAlpha(theme.colors.backgroundGradient[theme.colors.backgroundGradient.length - 1], 0.6),
					]}
					locations={[0.4, 1]}
					style={StyleSheet.absoluteFill}
					pointerEvents="none"
				/>
			)}
			{/* On liquid glass themes the wallpaper takes its colours from the album art */}
			<LiquidBackdrop variant="player" palette={albumColors ?? undefined}>
				<SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
					{/* Header with close button */}
					<View style={styles.header}>
						<TouchableOpacity onPress={() => router.back()} style={skin.control(36)} accessibilityLabel="Close">
							<Ionicons name="chevron-down" size={20} color={theme.colors.controlIcon} />
						</TouchableOpacity>
						<Text
							style={[
								styles.headerTitle,
								skin.headingMuted,
								{
									fontFamily: skin.tab.label.fontFamily,
									fontSize: theme.typography.captionSize,
									fontWeight: theme.typography.captionWeight,
								},
							]}
						>
							NOW PLAYING
						</Text>
						<View style={styles.headerSpacer} />
					</View>

					{/* Player Content */}
					<View style={styles.content}>
						{/* Relative Anchor Parent for Album Box */}
						<View style={styles.albumStageContainer}>
							{/* Halo that breathes with the music */}
							{reacts('glow') && albumBox.width > 0 && (
								<Animated.View
									pointerEvents="none"
									style={[
										styles.halo,
										{
											width: artworkWidget === 'glass-cylinder' ? 190 * theme.look.carousel.cardScale : albumBox.width,
											height: artworkWidget === 'glass-cylinder' ? 250 * theme.look.carousel.cardScale : albumBox.height,
											borderRadius: theme.metrics.borderRadiusLarge,
											boxShadow: `0px 0px 44px 10px ${withAlpha(theme.colors.accentPrimary, 0.6)}`,
										},
										glowAnimatedStyle,
									]}
								/>
							)}

							{/* 1. Absolute Visualizer Layer — Sits BEHIND the Album Art */}
							{albumBox.width > 0 && artworkWidget !== 'glass-cylinder' && (
								<AlbumBeatVisualizer
									albumGeometry={albumGeometry}
									albumWidth={albumBox.width}
									albumHeight={albumBox.height}
									albumBorderRadius={albumBox.borderRadius}
									artworkColor={bgColors[0]}
									isCircle={artworkWidget === 'vinyl'}
								/>
							)}

							{/* 2. Measured Album Art Element — Sits in FRONT of the Visualizer */}
							<Animated.View
								onLayout={(e) => {
									const { width, height } = e.nativeEvent.layout
									if (width > 0 && height > 0) {
										const radius =
											artworkWidget === 'vinyl'
												? Math.min(width, height) / 2
												: theme.metrics.borderRadiusMedium
										albumGeometry.onAlbumLayout(e, radius)
										const roundedW = Math.round(width)
										const roundedH = Math.round(height)
										const roundedR = Math.round(radius)
										setAlbumBox((prev) => {
											if (
												prev.width === roundedW &&
												prev.height === roundedH &&
												prev.borderRadius === roundedR
											) {
												return prev
											}
											return { width: roundedW, height: roundedH, borderRadius: roundedR }
										})
									}
								}}
								style={[
									styles.albumElementBox,
									reacts('scale') && scaleAnimatedStyle,
									reacts('wobble') && artworkWidget !== 'glass-cylinder' && wobbleAnimatedStyle,
								]}
							>
								{artworkWidget === 'glass-cylinder' ? (
									<GlassCylinderCarousel
										queue={queue}
										currentTrack={currentTrack}
										onSelectTrack={playTrack}
										artworkColor={bgColors[0]}
									/>
								) : artworkWidget === 'vinyl' ? (
									<VinylAlbumArt
										artwork={currentTrack?.artwork}
										isPlaying={isPlaying}
										soft={theme.look.material === 'soft'}
										accentColor={theme.colors.accentPrimary}
									/>
								) : (
									<GlassCard style={styles.albumCard} intensity="heavy">
										{currentTrack?.artwork ? (
											<Image
												source={{ uri: currentTrack.artwork }}
												style={[
													styles.albumArt,
													{ borderRadius: theme.metrics.borderRadiusMedium },
												]}
												contentFit="cover"
												transition={300}
											/>
										) : (
											<LinearGradient
												colors={theme.colors.accentGradient as [string, string, ...string[]]}
												start={{ x: 0, y: 0 }}
												end={{ x: 1, y: 1 }}
												style={[
													styles.albumArt,
													styles.albumPlaceholder,
													{ borderRadius: theme.metrics.borderRadiusMedium },
												]}
											>
												<Ionicons name="musical-notes" size={80} color="rgba(255,255,255,0.8)" />
											</LinearGradient>
										)}
									</GlassCard>
								)}
							</Animated.View>
						</View>

						{/* Song info and controls share one refracting pane on liquid glass themes */}
						<MaybeLiquidGlass radius={44} style={styles.liquidPanel}>
							{/* Song Info */}
							<View style={styles.songInfo}>
								<Text
									style={[
										styles.songTitle,
										skin.heading,
										{ fontSize: theme.typography.titleSize + 4, fontWeight: theme.typography.titleWeight },
									]}
									numberOfLines={2}
								>
									{currentTrack?.title || 'No track selected'}
								</Text>
								<Text
									style={[
										styles.songArtist,
										skin.headingMuted,
										{ fontSize: theme.typography.bodySize + 1 },
									]}
									numberOfLines={1}
								>
									{currentTrack?.artist || 'Unknown artist'}
								</Text>
							</View>

							{/* Progress Bar */}
							<View style={styles.progressContainer}>
								<ProgressBar />
							</View>

							{/* Controls */}
							<View style={[styles.controlsContainer, liquidGlassEnabled && styles.liquidControls]}>
								{/* Shuffle */}
								<TouchableOpacity
									onPress={handleShuffle}
									style={styles.secondaryControl}
									accessibilityLabel="Shuffle"
								>
									<Ionicons
										name="shuffle"
										size={22}
										color={shuffleEnabled ? theme.colors.accentPrimary : theme.colors.controlIcon}
										style={{ opacity: shuffleEnabled ? 1 : 0.4 }}
									/>
								</TouchableOpacity>

								{/* Previous */}
								<TouchableOpacity
									onPress={handlePrevious}
									style={skin.control(sideSize)}
									accessibilityLabel="Previous song"
								>
									<Ionicons name="play-skip-back" size={26} color={theme.colors.controlIcon} />
								</TouchableOpacity>

								{/* Play / Pause */}
								{buttonWidget === 'neumorphic-convex' ? (
									<NeumorphicPlayButton isPlaying={isPlaying} onPress={handlePlayPause} size={playSize} />
								) : (
									<TouchableOpacity
										onPress={handlePlayPause}
										accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
										style={{
											width: playSize,
											height: playSize,
											borderRadius: skin.play.radius(playSize),
											boxShadow: skin.play.shadow,
										}}
									>
										<LinearGradient
											colors={skin.play.gradient(isPlaying) as [string, string, ...string[]]}
											start={{ x: 0, y: 0 }}
											end={{ x: 1, y: 1 }}
											style={[
												styles.playButtonGradient,
												{ borderRadius: skin.play.radius(playSize) },
												skin.play.ring,
											]}
										>
											{/* the gloss on a gel button */}
											{theme.look.material === 'gloss' && (
												<LinearGradient
													colors={['rgba(255,255,255,0.65)', 'rgba(255,255,255,0)']}
													style={[styles.gel, { borderRadius: skin.play.radius(playSize) }]}
												/>
											)}
											<Ionicons
												name={isPlaying ? 'pause' : 'play'}
												size={Math.round(playSize * 0.48)}
												color={skin.play.icon}
											/>
										</LinearGradient>
									</TouchableOpacity>
								)}

								{/* Next */}
								<TouchableOpacity
									onPress={handleNext}
									style={skin.control(sideSize)}
									accessibilityLabel="Next song"
								>
									<Ionicons name="play-skip-forward" size={26} color={theme.colors.controlIcon} />
								</TouchableOpacity>

								{/* Repeat */}
								<TouchableOpacity
									onPress={handleRepeat}
									style={styles.secondaryControl}
									accessibilityLabel={`Repeat ${repeatMode}`}
								>
									<Ionicons
										name="repeat"
										size={22}
										color={repeatMode === 'off' ? theme.colors.controlIcon : theme.colors.accentPrimary}
										style={{ opacity: repeatOpacity }}
									/>

									{repeatMode === 'one' && (
										<View
											style={[
												styles.repeatOneDot,
												{ backgroundColor: theme.colors.accentPrimary },
											]}
										/>
									)}
								</TouchableOpacity>
							</View>

							{/* Volume */}
							<View style={styles.volumeContainer}>
								{volumeWidget === 'steampunk-cog' ? (
									<SteampunkCogVolume
										accentColor={theme.colors.accentPrimary}
										audioReactive={reactivity}
									/>
								) : volumeWidget === 'rotary-knob' ? (
									<RotaryVolumeKnob accentColor={theme.colors.accentPrimary} />
								) : (
									<VolumeSlider minimal={volumeWidget === 'minimal-pill'} />
								)}
							</View>
						</MaybeLiquidGlass>
					</View>
				</SafeAreaView>
				{reacts('side-pulse') && (
					<View style={StyleSheet.absoluteFill} pointerEvents="none">
						<SideBeatPulse overrideConfig={{ enabled: true, type: 'side-flanks', colorMode: 'theme-accent' }} />
					</View>
				)}
			</LiquidBackdrop>
		</LinearGradient>
	)
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	safeArea: {
		flex: 1,
	},
	header: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
		paddingHorizontal: 20,
		paddingVertical: 8,
	},
	headerSpacer: {
		width: 36,
		height: 36,
	},
	headerTitle: {
		letterSpacing: 2,
		textTransform: 'uppercase',
	},
	content: {
		flex: 1,
		paddingHorizontal: 24,
		justifyContent: 'center',
		gap: 20,
	},
	albumStageContainer: {
		alignSelf: 'center',
		alignItems: 'center',
		justifyContent: 'center',
		position: 'relative',
		overflow: 'visible',
	},
	halo: {
		position: 'absolute',
	},
	albumElementBox: {
		alignItems: 'center',
		justifyContent: 'center',
		position: 'relative',
		zIndex: 2,
	},
	albumCard: {
		alignSelf: 'center',
		padding: 0,
		overflow: 'hidden',
	},
	albumArt: {
		width: ALBUM_ART_SIZE,
		height: ALBUM_ART_SIZE,
		maxWidth: 340,
		maxHeight: 340,
	},
	albumPlaceholder: {
		justifyContent: 'center',
		alignItems: 'center',
	},
	songInfo: {
		alignItems: 'center',
		gap: 4,
		paddingHorizontal: 16,
	},
	songTitle: {
		textAlign: 'center',
	},
	songArtist: {
		textAlign: 'center',
	},
	progressContainer: {
		paddingHorizontal: 4,
	},
	liquidPanel: {
		marginHorizontal: -10,
		paddingHorizontal: 12,
		paddingVertical: 18,
		gap: 14,
	},
	controlsContainer: {
		flexDirection: 'row',
		justifyContent: 'center',
		alignItems: 'center',
		gap: 16,
	},
	liquidControls: {
		gap: 8, // five buttons must fit inside the pane on narrow phones
	},
	secondaryControl: {
		padding: 8,
		position: 'relative',
	},
	playButtonGradient: {
		width: '100%',
		height: '100%',
		justifyContent: 'center',
		alignItems: 'center',
		overflow: 'hidden',
	},
	gel: {
		position: 'absolute',
		top: 3,
		left: 8,
		right: 8,
		height: '44%',
	},
	repeatOneDot: {
		position: 'absolute',
		bottom: 4,
		alignSelf: 'center',
		width: 4,
		height: 4,
		borderRadius: 2,
	},
	volumeContainer: {
		paddingHorizontal: 16,
	},
})
