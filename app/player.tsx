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
import { useTheme } from '../src/components/ThemeProvider'
import { GlassCard } from '../src/components/GlassCard'
import { ProgressBar } from '../src/components/ProgressBar'
import { VolumeSlider } from '../src/components/VolumeSlider'
import { BackgroundParticles } from '../src/components/BackgroundParticles'
import { LiquidBackdrop, MaybeLiquidGlass } from '../src/components/glass/LiquidGlass'
import { VinylAlbumArt } from '../src/components/skeuo/VinylAlbumArt'
import { RotaryVolumeKnob } from '../src/components/skeuo/RotaryVolumeKnob'
import { SteampunkCogVolume } from '../src/components/skeuo/SteampunkCogVolume'
import { NeumorphicPlayButton } from '../src/components/controls/NeumorphicPlayButton'
import { NeumorphicSurface } from '../src/components/surfaces/NeumorphicSurface'
import { GlassCylinderCarousel } from '../src/components/glass/GlassCylinderCarousel'
import { usePlayerStore } from '../src/stores/playerStore'
import { useHapticFeedback } from '../src/hooks/useHapticFeedback'
import { useAudioReactivity } from '../src/hooks/useAudioReactivity'
import { AlbumBeatVisualizer } from '../src/components/AlbumBeatVisualizer'
import { useAlbumGeometry } from '../src/hooks/useAlbumGeometry'
import Animated from 'react-native-reanimated'
import { extractImageColors } from '../src/utils/imageColors'
import type { RepeatMode } from '../src/types'

const { width: SCREEN_WIDTH } = Dimensions.get('window')
const ALBUM_ART_SIZE = SCREEN_WIDTH - 80

/**
 * Full-screen Now Playing modal.
 * Album art, song info, seekable progress bar, controls,
 * volume slider, shuffle/repeat toggles.
 */
export default function PlayerScreen() {
	const theme = useTheme()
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

	const [bgColors, setBgColors] = useState<string[]>(
		theme.colors.backgroundGradient
	)
	const [albumBox, setAlbumBox] = useState({ width: 0, height: 0, borderRadius: 0 })
	const albumGeometry = useAlbumGeometry()

	// Audio-reactive visual layer
	const { glowAnimatedStyle, scaleAnimatedStyle } = useAudioReactivity(
		theme.widgets?.audioReactivity
	)

	// Componentized Hardware Widget Affordances
	const artworkWidget =
		theme.widgets?.artworkDisplay ||
		(theme.id === 'liquid-glass' || theme.id === 'frutiger-aero'
			? 'glass-cylinder'
			: theme.id === 'skeuomorphism' || theme.id === 'neomorphism'
			? 'vinyl'
			: 'floating-card')

	const volumeWidget =
		theme.widgets?.volumeControl ||
		(theme.id === 'skeuomorphism' ? 'rotary-knob' : 'slider')

	const buttonWidget =
		theme.widgets?.playButton ||
		(theme.id === 'neomorphism' || theme.id === 'skeuomorphism'
			? 'neumorphic-convex'
			: 'glossy-orb')

	// Extract colors from album art for dynamic background (except neumorphism/skeuomorphism which require consistent chassis color)
	useEffect(() => {
		if (theme.id === 'neomorphism' || theme.id === 'skeuomorphism') {
			setBgColors(theme.colors.backgroundGradient)
			return
		}
		if (currentTrack?.artwork) {
			extractImageColors(currentTrack.artwork).then((colors) => {
				setBgColors([colors.primary, colors.secondary, colors.background])
			})
		} else {
			setBgColors(theme.colors.backgroundGradient)
		}
	}, [currentTrack?.artwork, theme.colors.backgroundGradient, theme.id])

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

	const [showVolume, setShowVolume] = useState(false)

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

	return (
		<LinearGradient
			colors={bgColors as [string, string, ...string[]]}
			start={{ x: 0, y: 0 }}
			end={{ x: 0.5, y: 1 }}
			style={styles.container}
		>
			{theme.id === 'frutiger-aero' && <BackgroundParticles />}
			{/* On liquid glass themes the wallpaper takes its colours from the album art */}
			<LiquidBackdrop
				variant="player"
				// wait for extracted colours; until then bgColors is just the theme gradient
				palette={currentTrack?.artwork && bgColors !== theme.colors.backgroundGradient ? bgColors : undefined}
			>
				<SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
					{/* Header with close button */}
					<View style={styles.header}>
						<TouchableOpacity
							onPress={() => router.back()}
							style={[
								styles.closeButton,
								{ backgroundColor: theme.colors.controlBackground },
							]}
						>
							<Ionicons name="chevron-down" size={20} color={theme.colors.controlIcon} />
						</TouchableOpacity>
						<Text
							style={[
								styles.headerTitle,
								theme.id === 'frutiger-aero' ? {
									color: 'rgba(200,230,255,0.9)',
									fontFamily: 'Orbitron_600SemiBold',
									fontSize: 11,
									letterSpacing: 2,
									textShadowColor: 'rgba(0,0,0,0.5)',
									textShadowOffset: { width: 0, height: 1 },
									textShadowRadius: 2,
								} : {
									color: theme.colors.textPrimary,
									fontSize: theme.typography.captionSize,
									fontWeight: theme.typography.captionWeight,
								},
							]}
						>
							NOW PLAYING
						</Text>
						<View style={styles.closeButton} />
					</View>

					{/* Player Content */}
					<View style={styles.content}>
						{/* Relative Anchor Parent for Album Box */}
						<View style={styles.albumStageContainer}>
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
							<View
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
								style={styles.albumElementBox}
							>
								{artworkWidget === 'glass-cylinder' ? (
									<GlassCylinderCarousel
										queue={queue}
										currentTrack={currentTrack}
										onSelectTrack={playTrack}
										themeId={theme.id}
										artworkColor={bgColors[0]}
									/>
								) : artworkWidget === 'vinyl' ? (
									<VinylAlbumArt
										artwork={currentTrack?.artwork}
										isPlaying={isPlaying}
										themeId={theme.id}
										accentColor={theme.colors.accentPrimary}
									/>
								) : (
									<Animated.View
										style={
											theme.widgets?.audioReactivity?.target === 'scale'
												? scaleAnimatedStyle
												: undefined
										}
									>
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
									</Animated.View>
								)}
							</View>
						</View>

						{/* Song info and controls share one refracting pane on liquid glass themes */}
						<MaybeLiquidGlass radius={44} style={styles.liquidPanel}>
							{/* Song Info */}
							<View style={styles.songInfo}>
								<Text
									style={[
										styles.songTitle,
										theme.id === 'frutiger-aero' ? {
											color: 'rgba(255,255,255,1)',
											fontSize: 26,
											fontFamily: 'Rajdhani_700Bold',
											textTransform: 'lowercase',
											textShadowColor: 'rgba(0,0,0,0.7)',
											textShadowOffset: { width: 0, height: 2 },
											textShadowRadius: 4,
										} : {
											color: theme.colors.textPrimary,
											fontSize: 22,
											fontWeight: '800',
										},
									]}
									numberOfLines={2}
								>
									{currentTrack?.title || 'No track selected'}
								</Text>
								<Text
									style={[
										styles.songArtist,
										theme.id === 'frutiger-aero' ? {
											color: 'rgba(200,230,255,0.9)',
											fontSize: 16,
											fontFamily: 'Rajdhani_600SemiBold',
											textTransform: 'lowercase',
											textShadowColor: 'rgba(0,0,0,0.6)',
											textShadowOffset: { width: 0, height: 1 },
											textShadowRadius: 3,
										} : {
											color: theme.colors.textSecondary,
											fontSize: theme.typography.bodySize,
										},
									]}
									numberOfLines={1}
								>
									{currentTrack?.artist || 'Unknown artist'}
								</Text>
							</View>

							{/* One slot: where we are in the song, or how loud it is */}
							{showVolume ? (
								<View style={styles.volumeContainer}>
									{volumeWidget === 'steampunk-cog' ? (
										<SteampunkCogVolume
											accentColor={theme.colors.accentPrimary}
											themeId={theme.id}
											audioReactive={theme.widgets?.audioReactivity}
										/>
									) : volumeWidget === 'rotary-knob' ? (
										<RotaryVolumeKnob accentColor={theme.colors.accentPrimary} themeId={theme.id} />
									) : (
										<VolumeSlider />
									)}
								</View>
							) : (
								<View style={styles.progressContainer}>
									<ProgressBar />
								</View>
							)}

							{/* Controls */}
							<View style={styles.controlsContainer}>
								{/* Previous */}
								{theme.id === 'neomorphism' ? (
									<TouchableOpacity onPress={handlePrevious}>
										<NeumorphicSurface borderRadius={28} elevation={4} style={styles.controlButton}>
											<Ionicons name="play-skip-back" size={24} color={theme.colors.controlIcon} />
										</NeumorphicSurface>
									</TouchableOpacity>
								) : (
									<TouchableOpacity
										onPress={handlePrevious}
										style={[
											styles.controlButton,
											{
												backgroundColor: theme.colors.controlBackground,
												borderRadius: 28,
												borderWidth: theme.id === 'skeuomorphism' ? 1.5 : 0,
												borderColor: 'rgba(255, 255, 255, 0.12)',
											},
										]}
									>
										<Ionicons name="play-skip-back" size={28} color={theme.colors.controlIcon} />
									</TouchableOpacity>
								)}

								{/* Play / Pause */}
								{buttonWidget === 'neumorphic-convex' ? (
									<NeumorphicPlayButton
										isPlaying={isPlaying}
										onPress={handlePlayPause}
										accentColor={theme.colors.accentPrimary}
										themeId={theme.id}
										size={76}
									/>
								) : (
									<TouchableOpacity
										onPress={handlePlayPause}
										style={[
											styles.playButton,
											theme.id === 'frutiger-aero' ? {
												shadowColor: isPlaying ? 'rgba(255,50,50,0.6)' : 'rgba(0,255,100,0.5)',
												shadowOffset: { width: 0, height: 4 },
												shadowOpacity: 1,
												shadowRadius: 10,
												elevation: 6,
											} : {
												shadowColor: theme.metrics.shadowAccent.color,
												shadowOffset: theme.metrics.shadowAccent.offset,
												shadowOpacity: theme.metrics.shadowAccent.opacity,
												shadowRadius: theme.metrics.shadowAccent.radius,
												elevation: theme.metrics.shadowAccent.elevation,
											},
										]}
									>
										<LinearGradient
											colors={
												theme.id === 'frutiger-aero'
													? isPlaying
														? ['rgba(255,100,100,0.9)', 'rgba(200,30,30,0.95)']
														: ['rgba(100,255,150,0.9)', 'rgba(20,200,80,0.95)']
													: (theme.colors.accentGradient as [string, string, ...string[]])
											}
											start={{ x: 0, y: 0 }}
											end={{ x: 1, y: 1 }}
											style={[
												styles.playButtonGradient,
												(theme.id === 'frutiger-aero' || buttonWidget === 'tactile-toggle') && {
													borderWidth: 1.5,
													borderColor: 'rgba(255,255,255,0.7)',
												}
											]}
										>
											<Ionicons name={isPlaying ? 'pause' : 'play'} size={36} color={theme.colors.textOnAccent} />
										</LinearGradient>
									</TouchableOpacity>
								)}

								{/* Next */}
								{theme.id === 'neomorphism' ? (
									<TouchableOpacity onPress={handleNext}>
										<NeumorphicSurface borderRadius={28} elevation={4} style={styles.controlButton}>
											<Ionicons name="play-skip-forward" size={24} color={theme.colors.controlIcon} />
										</NeumorphicSurface>
									</TouchableOpacity>
								) : (
									<TouchableOpacity
										onPress={handleNext}
										style={[
											styles.controlButton,
											{
												backgroundColor: theme.colors.controlBackground,
												borderRadius: 28,
												borderWidth: theme.id === 'skeuomorphism' ? 1.5 : 0,
												borderColor: 'rgba(255, 255, 255, 0.12)',
											},
										]}
									>
										<Ionicons name="play-skip-forward" size={28} color={theme.colors.controlIcon} />
									</TouchableOpacity>
								)}

							</View>


							{/* Shuffle, volume, repeat */}
							<View style={styles.secondaryRow}>
								{(
									[
										{ icon: 'shuffle', label: 'Shuffle', on: shuffleEnabled, press: handleShuffle },
										{
											icon: 'volume-medium',
											label: 'Volume',
											on: showVolume,
											press: () => setShowVolume((v) => !v),
										},
										{
											icon: 'repeat',
											label: repeatMode === 'one' ? 'Repeat one' : 'Repeat',
											on: repeatMode !== 'off',
											press: handleRepeat,
										},
									] as const
								).map((item) => (
									<TouchableOpacity
										key={item.icon}
										onPress={item.press}
										style={[
											styles.secondaryControl,
											item.on && { backgroundColor: theme.colors.controlBackgroundActive },
										]}
										accessibilityRole="button"
										accessibilityState={{ selected: item.on }}
										accessibilityLabel={item.label}
									>
										<Ionicons
											name={item.icon}
											size={20}
											color={item.on ? theme.colors.accentPrimary : theme.colors.controlIcon}
										/>
										<Text style={[styles.secondaryText, { color: theme.colors.textSecondary }]}>
											{item.label}
										</Text>
									</TouchableOpacity>
								))}
							</View>
						</MaybeLiquidGlass>
					</View>
				</SafeAreaView>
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
	closeButton: {
		width: 36,
		height: 36,
		borderRadius: 18,
		justifyContent: 'center',
		alignItems: 'center',
	},
	closeIcon: {
		fontSize: 16,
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
	albumPlaceholderEmoji: {
		fontSize: 80,
	},
	songInfo: {
		alignItems: 'center',
		gap: 4,
		paddingHorizontal: 16,
	},
	songTitle: {
		textAlign: 'center',
		letterSpacing: -0.3,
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
		gap: 24,
	},
	secondaryRow: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		gap: 8,
	},
	secondaryControl: {
		flex: 1,
		minHeight: 44,
		borderRadius: 22,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 6,
	},
	secondaryText: {
		fontSize: 12,
		fontWeight: '600',
	},
	controlButton: {
		width: 56,
		height: 56,
		justifyContent: 'center',
		alignItems: 'center',
	},
	controlIcon: {
		fontSize: 24,
	},
	playButton: {
		width: 72,
		height: 72,
		borderRadius: 36,
	},
	playButtonGradient: {
		width: '100%',
		height: '100%',
		borderRadius: 36,
		justifyContent: 'center',
		alignItems: 'center',
		overflow: 'hidden',
	},
	playIcon: {
		fontSize: 32,
	},
	volumeContainer: {
		paddingHorizontal: 16,
	},
})
