import React, { useState, useCallback, useMemo, useRef } from 'react'
import { Ionicons } from '@expo/vector-icons'
import {
	StyleSheet,
	Text,
	View,
	FlatList,
	ActivityIndicator,
	Platform,
	TouchableOpacity,
} from 'react-native'
import { useIsFocused, useRouter } from 'expo-router'
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing, withSequence } from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTheme } from '../../src/components/ThemeProvider'
import { GlassCard } from '../../src/components/GlassCard'
import { SearchBar } from '../../src/components/SearchBar'
import { BackgroundParticles } from '../../src/components/BackgroundParticles'
import { SongListItem } from '../../src/components/SongListItem'
import { usePlayerStore } from '../../src/stores/playerStore'
import { searchSongs } from '../../src/services/api'
import { downloadSong, deleteDownloadedSong } from '../../src/services/downloadService'
import { useDownloadStore } from '../../src/stores/downloadStore'
import { PlaylistModal } from '../../src/components/PlaylistModal'
import { AutoPlaylistModal } from '../../src/components/AutoPlaylistModal'
import { useDeviceMediaStore } from '../../src/stores/deviceMediaStore'
import { usePlaylistStore } from '../../src/stores/playlistStore'
import { useAutoPlaylistStore } from '../../src/stores/autoPlaylistStore'
import { dedupeTracks } from '../../src/utils/dedupe'
import { shuffled } from '../../src/utils/queue'
import type { Song, Track } from '../../src/types'

/** how many songs to suggest before a search */
const SUGGESTIONS = 8

const toTrack = (song: Song): Track => ({
	id: song.id,
	url: '',
	title: song.title,
	artist: song.artist,
	artwork: song.thumbnail,
	duration: song.duration,
})

const toSong = (track: Track): Song => ({ ...track, videoId: track.id, thumbnail: track.artwork || '' })

/**
 * Animated "gas" backdrop for the empty-state hero card (Frutiger Aero only).
 * Owns its own shared values and stops entirely when the tab is not focused or
 * the hero is gone, so nothing keeps animating in the background.
 */
function HeroBlobs() {
	const isFocused = useIsFocused()
	const rotation1 = useSharedValue(0)
	const rotation2 = useSharedValue(0)
	const scale1 = useSharedValue(1)
	const scale2 = useSharedValue(1)

	React.useEffect(() => {
		if (!isFocused) return
		rotation1.value = withRepeat(withTiming(360, { duration: 15000, easing: Easing.linear }), -1, false)
		rotation2.value = withRepeat(withTiming(-360, { duration: 20000, easing: Easing.linear }), -1, false)
		scale1.value = withRepeat(
			withSequence(
				withTiming(1.3, { duration: 4000, easing: Easing.inOut(Easing.ease) }),
				withTiming(1, { duration: 4000, easing: Easing.inOut(Easing.ease) })
			),
			-1,
			true
		)
		scale2.value = withRepeat(
			withSequence(
				withTiming(1.4, { duration: 5000, easing: Easing.inOut(Easing.ease) }),
				withTiming(1, { duration: 5000, easing: Easing.inOut(Easing.ease) })
			),
			-1,
			true
		)
	}, [isFocused, rotation1, rotation2, scale1, scale2])

	const animatedBlob1 = useAnimatedStyle(() => ({
		transform: [
			{ rotate: `${rotation1.value}deg` },
			{ scaleX: 1.5 * scale1.value },
			{ scaleY: scale1.value },
		],
	}))

	const animatedBlob2 = useAnimatedStyle(() => ({
		transform: [
			{ rotate: `${rotation2.value}deg` },
			{ scaleX: scale2.value },
			{ scaleY: 1.2 * scale2.value },
		],
	}))

	if (!isFocused) return null

	return (
		<>
			<Animated.View style={[{ position: 'absolute', top: -60, left: -60, width: 320, height: 320 }, animatedBlob1]}>
				<LinearGradient
					colors={['rgba(0, 255, 200, 0.75)', 'transparent']}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={{ width: '100%', height: '100%', borderRadius: 160 }}
				/>
			</Animated.View>
			<Animated.View style={[{ position: 'absolute', bottom: -120, right: -80, width: 400, height: 400 }, animatedBlob2]}>
				<LinearGradient
					colors={['rgba(0, 150, 255, 0.85)', 'transparent']}
					start={{ x: 1, y: 1 }}
					end={{ x: 0, y: 0 }}
					style={{ width: '100%', height: '100%', borderRadius: 200 }}
				/>
			</Animated.View>
			{/* Glossy overlay to simulate refraction thickness */}
			<LinearGradient
				colors={['rgba(255, 255, 255, 0.6)', 'rgba(255, 255, 255, 0)']}
				start={{ x: 0, y: 0 }}
				end={{ x: 0, y: 1 }}
				style={StyleSheet.absoluteFillObject}
				pointerEvents="none"
			/>
		</>
	)
}

/**
 * Home / Search screen.
 * - Hero search bar at the top
 * - Before a search: quick actions and recently played songs
 * - Search results from YouTube Music
 */
export default function SearchScreen() {
	const theme = useTheme()
	const play = usePlayerStore((s) => s.play)
	const currentTrack = usePlayerStore((s) => s.currentTrack)

	const [results, setResults] = useState<Song[]>([])
	const [isSearching, setIsSearching] = useState(false)
	const [hasSearched, setHasSearched] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [modalVisible, setModalVisible] = useState(false)
	const [selectedSong, setSelectedSong] = useState<Song | null>(null)
	const isDownloaded = useDownloadStore((s) => s.isDownloaded)
	const router = useRouter()
	const [mixVisible, setMixVisible] = useState(false)
	const latestSearch = useRef(0)

	const downloads = useDownloadStore((s) => s.downloadedTracks)
	const deviceTracks = useDeviceMediaStore((s) => s.deviceTracks)
	const playlists = usePlaylistStore((s) => s.playlists)
	const songMetadata = useAutoPlaylistStore((s) => s.songMetadata)

	// songs we can offer before anything is searched: recently played first
	const suggestions = useMemo(() => {
		const library = dedupeTracks([...downloads, ...deviceTracks, ...playlists.flatMap((p) => p.tracks)]).unique
		const playedAt = (t: Track) => songMetadata[t.id]?.lastPlayedAt ?? ''
		const recent = library
			.filter((t) => playedAt(t))
			.sort((a, b) => playedAt(b).localeCompare(playedAt(a)))
		return recent.length > 0
			? { title: 'Recently played', tracks: recent.slice(0, SUGGESTIONS) }
			: { title: 'From your library', tracks: library.slice(0, SUGGESTIONS) }
	}, [downloads, deviceTracks, playlists, songMetadata])

	const shownTracks = useMemo(
		() => (hasSearched ? results.map(toTrack) : suggestions.tracks),
		[hasSearched, results, suggestions]
	)
	const shownSongs = useMemo(() => (hasSearched ? results : suggestions.tracks.map(toSong)), [
		hasSearched,
		results,
		suggestions,
	])

	const handleMenuAction = useCallback((action: 'download' | 'playlist', song: Song) => {
		if (action === 'playlist') {
			setSelectedSong(song)
			setModalVisible(true)
		} else if (action === 'download') {
			if (isDownloaded(song.id)) {
				deleteDownloadedSong(song.id)
			} else {
				downloadSong(song)
			}
		}
	}, [isDownloaded])

	const handleSearch = useCallback(async (query: string) => {
		const request = ++latestSearch.current
		if (!query.trim()) {
			setResults([])
			setHasSearched(false)
			setError(null)
			setIsSearching(false)
			return
		}

		setIsSearching(true)
		setError(null)
		setHasSearched(true)

		try {
			const songs = await searchSongs(query)
			// ignore replies to searches that have since been replaced
			if (request === latestSearch.current) setResults(songs)
		} catch (err) {
			if (request !== latestSearch.current) return
			setError(err instanceof Error ? err.message : "Couldn't search for music.")
			setResults([])
		} finally {
			if (request === latestSearch.current) setIsSearching(false)
		}
	}, [])

	const handleSongPress = useCallback(
		(song: Song) => {
			const track = shownTracks.find((t) => t.id === song.id)
			if (track) play(track, shownTracks)
		},
		[play, shownTracks]
	)

	const handleShufflePhone = () => {
		if (deviceTracks.length === 0) return router.push('/library')
		const order = shuffled(deviceTracks)
		play(order[0], order)
	}

	const quickAction = (icon: keyof typeof Ionicons.glyphMap, label: string, hint: string, onPress: () => void) => (
		<TouchableOpacity
			style={[
				styles.quickAction,
				{
					backgroundColor: theme.colors.controlBackground,
					borderColor: theme.colors.divider,
					borderRadius: theme.metrics.borderRadiusMedium,
				},
			]}
			onPress={onPress}
		>
			<Ionicons name={icon} size={22} color={theme.colors.accentPrimary} />
			<View style={styles.quickText}>
				<Text style={[styles.quickLabel, { color: theme.colors.textPrimary }]} numberOfLines={1}>
					{label}
				</Text>
				<Text style={[styles.quickHint, { color: theme.colors.textSecondary }]} numberOfLines={1}>
					{hint}
				</Text>
			</View>
		</TouchableOpacity>
	)

	const keyExtractor = useCallback((item: Song) => item.id, [])

	const currentTrackId = currentTrack?.id
	const renderItem = useCallback(
		({ item }: { item: Song }) => (
			<SongListItem
				song={item}
				onPress={handleSongPress}
				isActive={currentTrackId === item.id}
				onMenuAction={handleMenuAction}
			/>
		),
		[handleSongPress, currentTrackId, handleMenuAction]
	)

	const renderSubHeader = () => (
		<View style={styles.subHeader}>
			{/* Before a search */}
			{!hasSearched && (
				<View style={styles.home}>
					<GlassCard style={[styles.heroCard, { overflow: 'hidden' as const }]} intensity="light">
						{theme.id === 'frutiger-aero' && <HeroBlobs />}
						<View style={styles.heroRow}>
							<Ionicons name="headset" size={40} color={theme.id === 'frutiger-aero' ? 'rgba(0,120,200,0.8)' : theme.colors.accentPrimary} />
							<View style={styles.heroText}>
								<Text style={[styles.heroTitle, { color: theme.colors.textPrimary, fontWeight: '700' }]}>
									{currentTrack ? 'Now playing' : 'Ready to play'}
								</Text>
								<Text style={[styles.heroSubtitle, { color: theme.colors.textSecondary }]} numberOfLines={1}>
									{currentTrack ? `${currentTrack.title} · ${currentTrack.artist}` : 'Search above, or pick up below.'}
								</Text>
							</View>
						</View>
					</GlassCard>

					<View style={styles.quickRow}>
						{quickAction('sparkles', 'Smart Mix', 'By mood', () => setMixVisible(true))}
						{quickAction(
							'shuffle',
							'Shuffle phone',
							deviceTracks.length > 0 ? `${deviceTracks.length.toLocaleString()} songs` : 'Scan first',
							handleShufflePhone
						)}
					</View>

					{shownSongs.length > 0 && (
						<Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>{suggestions.title}</Text>
					)}
				</View>
			)}

			{/* No results */}
			{hasSearched && !isSearching && results.length === 0 && !error && (
				<View style={styles.noResults}>
					<Ionicons name="search" size={36} color={theme.colors.textMuted} />
					<Text
						style={[
							styles.noResultsText,
							{ color: theme.colors.textSecondary },
						]}
					>
						No songs found. Try a different search.
					</Text>
				</View>
			)}

			{/* Results count */}
			{hasSearched && results.length > 0 && (
				<Text
					style={[
						styles.resultsCount,
						{
							color: theme.colors.textSecondary,
							fontSize: theme.typography.captionSize,
						},
					]}
				>
					{results.length} result{results.length !== 1 ? 's' : ''}
				</Text>
			)}
		</View>
	)

	return (
		<LinearGradient
			colors={theme.colors.backgroundGradient as [string, string, ...string[]]}
			start={theme.colors.backgroundGradientStart}
			end={theme.colors.backgroundGradientEnd}
			style={styles.container}
		>
			<BackgroundParticles />
			<SafeAreaView style={styles.safeArea} edges={['top']}>
				{/* Fixed Search Header — never unmounts, preserves focus and keyboard state */}
				<View style={styles.fixedHeader}>
					<View style={styles.titleRow}>
						<Text
							style={[
								styles.title,
								{
									color: theme.colors.textPrimary,
									fontSize: 32,
									fontWeight: theme.typography.titleWeight,
									fontFamily: theme.typography.fontFamily,
									textShadowColor: theme.typography.textShadowColor,
									textShadowOffset: theme.typography.textShadowOffset,
									textShadowRadius: theme.typography.textShadowRadius,
								},
							]}
						>
							Discover
						</Text>
						<TouchableOpacity
							onPress={() => router.push('/admin')}
							style={[styles.adminButton, { backgroundColor: theme.colors.controlBackground }]}
							accessibilityLabel="Admin logs"
						>
							<Ionicons name="pulse-outline" size={18} color={theme.colors.controlIcon} />
						</TouchableOpacity>
					</View>
					<View style={styles.searchContainer}>
						<SearchBar
							onSearch={handleSearch}
							isLoading={isSearching}
							placeholder="Search YouTube Music..."
						/>
					</View>

					{/* Error message */}
					{error && (
						<GlassCard style={styles.errorCard} intensity="light">
							<Text style={[styles.errorText, { color: '#FF6B6B' }]}>
								<Ionicons name="warning" size={14} color="#FF6B6B" /> {error}
							</Text>
						</GlassCard>
					)}
				</View>

				<FlatList
					data={shownSongs}
					extraData={currentTrack?.id}
					keyExtractor={keyExtractor}
					ListHeaderComponent={renderSubHeader}
					renderItem={renderItem}
					initialNumToRender={12}
					maxToRenderPerBatch={8}
					updateCellsBatchingPeriod={40}
					windowSize={7}
					removeClippedSubviews={Platform.OS === 'android'}
					contentContainerStyle={styles.listContent}
					showsVerticalScrollIndicator={false}
					keyboardShouldPersistTaps="handled"
					// Extra padding at the bottom for the tab bar + mini player
					ListFooterComponent={<View style={{ height: 140 }} />}
				/>


				{/* Loading overlay */}
				{isSearching && results.length === 0 && (
					<View style={styles.loadingOverlay}>
						<ActivityIndicator
							size="large"
							color={theme.colors.accentPrimary}
						/>
					</View>
				)}
			</SafeAreaView>
			
			<PlaylistModal
				visible={modalVisible}
				onClose={() => setModalVisible(false)}
				song={selectedSong}
			/>
			<AutoPlaylistModal visible={mixVisible} onClose={() => setMixVisible(false)} />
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
	listContent: {
		paddingHorizontal: 16,
	},
	fixedHeader: {
		paddingHorizontal: 16,
		paddingTop: 12,
		paddingBottom: 4,
		gap: 4,
	},
	subHeader: {
		paddingBottom: 8,
	},
	title: {

		letterSpacing: -0.5,
	},
	subtitle: {
		marginBottom: 16,
	},
	searchContainer: {
		marginTop: 12,
		marginBottom: 8,
	},
	errorCard: {
		marginBottom: 16,
	},
	errorText: {
		fontSize: 13,
		fontWeight: '500',
		textAlign: 'center',
	},
	home: {
		gap: 12,
	},
	heroCard: {
		marginTop: 8,
	},
	heroRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 16,
	},
	heroText: {
		flex: 1,
		gap: 4,
	},
	heroTitle: {
		fontSize: 20,
		fontWeight: '700',
	},
	heroSubtitle: {
		fontSize: 14,
		lineHeight: 20,
	},
	quickRow: {
		flexDirection: 'row',
		gap: 10,
	},
	quickAction: {
		flex: 1,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		padding: 12,
		borderWidth: 1,
	},
	quickText: {
		flex: 1,
	},
	quickLabel: {
		fontSize: 14,
		fontWeight: '700',
	},
	quickHint: {
		fontSize: 12,
		marginTop: 1,
	},
	sectionTitle: {
		fontSize: 17,
		fontWeight: '700',
		marginTop: 4,
		marginLeft: 4,
	},
	titleRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
	},
	adminButton: {
		width: 40,
		height: 40,
		borderRadius: 20,
		alignItems: 'center',
		justifyContent: 'center',
	},
	noResults: {
		alignItems: 'center',
		paddingVertical: 40,
		gap: 12,
	},
	noResultsEmoji: {
		fontSize: 36,
	},
	noResultsText: {
		fontSize: 14,
		textAlign: 'center',
	},
	resultsCount: {
		fontWeight: '600',
		marginBottom: 8,
		marginLeft: 4,
	},
	loadingOverlay: {
		...StyleSheet.absoluteFillObject,
		justifyContent: 'center',
		alignItems: 'center',
		backgroundColor: 'rgba(0, 0, 0, 0.1)',
	},
})
