import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, BackHandler, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTheme } from '../src/components/ThemeProvider'
import { ScreenShell } from '../src/components/kit/ScreenShell'
import { ChoiceRow, Choice } from '../src/components/kit/ChoiceRow'
import { Segmented } from '../src/components/kit/Segmented'
import { TripleWheel, FittedWheel } from '../src/components/kit/TripleWheel'
import { WheelCard } from '../src/components/kit/WheelCard'
import { EmptyState } from '../src/components/kit/EmptyState'
import { usePlayerStore } from '../src/stores/playerStore'
import { usePlaylistStore } from '../src/stores/playlistStore'
import { useDownloadStore } from '../src/stores/downloadStore'
import { useDeviceMediaStore } from '../src/stores/deviceMediaStore'
import { useAutoPlaylistStore } from '../src/stores/autoPlaylistStore'
import { useHapticFeedback } from '../src/hooks/useHapticFeedback'
import { CURVE_NAMES, MOOD_NAMES, generateAutoPlaylist } from '../src/utils/playlistGenerator'
import { dedupeTracks } from '../src/utils/dedupe'
import { formatTime } from '../src/utils/formatTime'
import type { EnergyCurve, GeneratedPlaylistResult, PlaylistMood, SongPoolSource, Track } from '../src/types'

type Family = 'energize' | 'unwind' | 'all'

const FAMILIES: Choice<Family>[] = [
	{ id: 'energize', label: 'Get moving', icon: 'flame-outline', hint: 'Workout, party, high energy' },
	{ id: 'unwind', label: 'Settle down', icon: 'cafe-outline', hint: 'Chill, focus, late night' },
	{ id: 'all', label: 'Surprise me', icon: 'dice-outline', hint: 'A bit of everything' },
]

const MOODS: Record<Exclude<Family, 'all'>, Choice<PlaylistMood>[]> = {
	energize: [
		{ id: 'workout', label: MOOD_NAMES.workout, icon: 'barbell-outline', hint: 'Hard and driving' },
		{ id: 'party', label: MOOD_NAMES.party, icon: 'musical-notes-outline', hint: 'Made for dancing' },
		{ id: 'hype', label: MOOD_NAMES.hype, icon: 'flash-outline', hint: 'The loudest you have' },
	],
	unwind: [
		{ id: 'chill', label: MOOD_NAMES.chill, icon: 'cafe-outline', hint: 'Easy and soft' },
		{ id: 'study', label: MOOD_NAMES.study, icon: 'book-outline', hint: 'Stays out of the way' },
		{ id: 'night', label: MOOD_NAMES.night, icon: 'moon-outline', hint: 'Slow, after dark' },
	],
}

const CURVES: EnergyCurve[] = ['ramp-up', 'steady', 'chill-down', 'rollercoaster', 'smart-shuffle']

const CURVE_HINTS: Record<EnergyCurve, string> = {
	'ramp-up': 'Climbs to a peak',
	steady: 'Holds one level',
	'chill-down': 'Eases off',
	rollercoaster: 'Rises and falls',
	'smart-shuffle': 'Mixed energy',
}

const LENGTHS = [
	{ id: '10', label: '10 songs' },
	{ id: '20', label: '20 songs' },
	{ id: '40', label: '40 songs' },
]

type Step = { at: 'family' } | { at: 'mood'; family: Exclude<Family, 'all'> } | { at: 'shape' } | { at: 'result' }

/** The smart mix maker, one small decision at a time. */
export default function SmartMixScreen() {
	const theme = useTheme()
	const router = useRouter()
	const haptic = useHapticFeedback()
	const play = usePlayerStore((s) => s.play)
	const playlists = usePlaylistStore((s) => s.playlists)
	const createPlaylist = usePlaylistStore((s) => s.createPlaylist)
	const downloads = useDownloadStore((s) => s.downloadedTracks)
	const deviceTracks = useDeviceMediaStore((s) => s.deviceTracks)
	const saved = useAutoPlaylistStore((s) => s.defaultConfig)

	const [step, setStep] = useState<Step>({ at: 'family' })
	const [mood, setMood] = useState<PlaylistMood>(saved?.mood ?? 'all')
	const [curve, setCurve] = useState<EnergyCurve>(saved?.energyCurve ?? 'ramp-up')
	const [length, setLength] = useState(() => {
		const wanted = saved?.targetCount ?? 20
		return wanted <= 12 ? '10' : wanted <= 25 ? '20' : '40'
	})
	const [source, setSource] = useState<SongPoolSource>(
		saved && saved.sourcePool !== 'playlist' ? saved.sourcePool : 'all'
	)
	const [result, setResult] = useState<GeneratedPlaylistResult | null>(null)
	const [isSaved, setIsSaved] = useState(false)

	// the same song from two places counts once
	const pool = useMemo<Track[]>(() => {
		if (source === 'device') return deviceTracks
		if (source === 'downloads') return downloads
		return dedupeTracks([...downloads, ...deviceTracks, ...playlists.flatMap((p) => p.tracks)]).unique
	}, [source, deviceTracks, downloads, playlists])

	const back = useCallback(() => {
		if (step.at === 'result') setStep({ at: 'shape' })
		else if (step.at === 'shape') setStep({ at: 'family' })
		else if (step.at === 'mood') setStep({ at: 'family' })
		else router.back()
	}, [step, router])

	useEffect(() => {
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			back()
			return true
		})
		return () => subscription.remove()
	}, [back])

	const make = () => {
		haptic.medium()
		const metadata = useAutoPlaylistStore.getState().songMetadata
		setResult(
			generateAutoPlaylist(pool, metadata, {
				mood,
				energyCurve: curve,
				targetCount: Number(length),
				sourcePool: source,
			})
		)
		setIsSaved(false)
		setStep({ at: 'result' })
	}

	let title = 'Smart mix'
	let subtitle: string | undefined = 'How do you want to feel?'
	let body: React.ReactNode

	if (step.at === 'family') {
		body = (
			<View style={styles.center}>
				<ChoiceRow
					stacked
					choices={FAMILIES}
					onSelect={(family) => {
						if (family === 'all') {
							setMood('all')
							setStep({ at: 'shape' })
						} else setStep({ at: 'mood', family })
					}}
				/>
			</View>
		)
	} else if (step.at === 'mood') {
		subtitle = 'Pick the closest'
		body = (
			<View style={styles.center}>
				<ChoiceRow
					stacked
					choices={MOODS[step.family]}
					onSelect={(next) => {
						setMood(next)
						setStep({ at: 'shape' })
					}}
				/>
			</View>
		)
	} else if (step.at === 'shape') {
		title = MOOD_NAMES[mood]
		subtitle = `${pool.length.toLocaleString()} songs to choose from`
		body =
			pool.length === 0 ? (
				<EmptyState
					icon="musical-notes-outline"
					title="No songs here yet"
					message="Scan your phone, download songs or add some to a playlist."
					actionLabel={source === 'all' ? 'Open library' : 'Use all my songs'}
					onAction={() => (source === 'all' ? router.replace('/library') : setSource('all'))}
				/>
			) : (
				<View style={styles.shape}>
					<TripleWheel
						items={CURVES}
						keyOf={(c) => c}
						direction="horizontal"
						itemSize={150}
						crossSize={120}
						index={CURVES.indexOf(curve)}
						onIndexChange={(i) => setCurve(CURVES[i])}
						label="Energy shape"
						renderItem={(c, focused) => (
							<View
								style={[
									styles.curve,
									{
										backgroundColor: focused ? theme.colors.accentPrimary : theme.colors.controlBackground,
									},
								]}
							>
								<Text
									style={[
										styles.curveName,
										{ color: focused ? theme.colors.textOnAccent : theme.colors.textPrimary },
									]}
								>
									{CURVE_NAMES[c]}
								</Text>
								<Text
									style={[
										styles.curveHint,
										{ color: focused ? theme.colors.textOnAccent : theme.colors.textSecondary },
									]}
								>
									{CURVE_HINTS[c]}
								</Text>
							</View>
						)}
					/>
					<View style={styles.options}>
						<Segmented options={LENGTHS} value={length} onChange={setLength} />
						<Segmented
							options={[
								{ id: 'all', label: 'All songs' },
								{ id: 'device', label: 'Phone' },
								{ id: 'downloads', label: 'Offline' },
							]}
							value={source === 'playlist' ? 'all' : source}
							onChange={setSource}
						/>
					</View>
					<ChoiceRow
						stacked
						choices={[{ id: 'make', label: 'Make my mix', icon: 'sparkles', hint: CURVE_HINTS[curve] }]}
						value="make"
						onSelect={make}
					/>
				</View>
			)
	} else if (result) {
		title = result.name
		subtitle = `${result.tracks.length} songs · ${formatTime(result.totalDurationSec)}`
		body =
			result.tracks.length === 0 ? (
				<EmptyState
					icon="sad-outline"
					title="Nothing fits that mood"
					message={result.note}
					actionLabel="Pick another mood"
					onAction={() => setStep({ at: 'family' })}
				/>
			) : (
				<View style={styles.fill}>
					{!!result.note && <Text style={[styles.note, { color: theme.colors.textSecondary }]}>{result.note}</Text>}
					<View style={styles.center}>
						<FittedWheel
							items={result.tracks}
							keyOf={(t) => t.id}
							maxItemSize={96}
							showCounter
							label="Songs in the mix"
							onActivate={(track) => play(track, result.tracks)}
							renderItem={(track, focused) => (
								<WheelCard
									title={track.title}
									subtitle={track.artist}
									meta={`Energy ${result.slotEnergies[result.tracks.indexOf(track)]}`}
									artwork={track.artwork}
									focused={focused}
								/>
							)}
						/>
					</View>
					<ChoiceRow
						choices={[
							{ id: 'play', label: 'Play', icon: 'play' },
							{ id: 'save', label: isSaved ? 'Saved' : 'Save', icon: isSaved ? 'checkmark' : 'bookmark-outline' },
							{ id: 'again', label: 'Remix', icon: 'refresh' },
						]}
						onSelect={(action) => {
							if (action === 'again') return make()
							if (action === 'play') {
								play(result.tracks[0], result.tracks)
								router.back()
							} else if (!isSaved) {
								haptic.notification('success')
								createPlaylist(result.name, result.tracks)
								setIsSaved(true)
								Alert.alert('Playlist saved', `Find "${result.name}" under Playlists.`)
							}
						}}
					/>
				</View>
			)
	}

	return (
		<ScreenShell title={title} subtitle={subtitle} onBack={back} aboveTabBar={false}>
			{body}
		</ScreenShell>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1, gap: 12 },
	center: { flex: 1, justifyContent: 'center' },
	shape: { flex: 1, justifyContent: 'space-evenly' },
	options: { gap: 10 },
	curve: { flex: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center', padding: 10, gap: 4 },
	curveName: { fontSize: 16, fontWeight: '800' },
	curveHint: { fontSize: 12, textAlign: 'center' },
	note: { fontSize: 13, textAlign: 'center' },
})
