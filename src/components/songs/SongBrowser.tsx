import React, { useCallback, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useTheme } from '../ThemeProvider'
import { TripleWheel, FittedWheel } from '../kit/TripleWheel'
import { WheelCard } from '../kit/WheelCard'
import { ChoiceRow, Choice } from '../kit/ChoiceRow'
import { SongActions } from './SongActions'
import { usePlayerStore } from '../../stores/playerStore'
import { useDownloadStore } from '../../stores/downloadStore'
import { useHapticFeedback } from '../../hooks/useHapticFeedback'
import { buildLetterIndex, letterOf } from '../../utils/wheel'
import { shuffled } from '../../utils/queue'
import { formatTime } from '../../utils/formatTime'
import type { Track } from '../../types'

/** the letter dial only helps once a list is long */
const DIAL_FROM = 12

interface SongBrowserProps {
	tracks: Track[]
	playlistId?: string
	/** set when the list is sorted by title, which makes the letter dial useful */
	sorted?: boolean
}

type Action = 'play' | 'shuffle' | 'more'

const ACTIONS: Choice<Action>[] = [
	{ id: 'play', label: 'Play all', icon: 'play' },
	{ id: 'shuffle', label: 'Shuffle', icon: 'shuffle' },
	{ id: 'more', label: 'Options', icon: 'ellipsis-horizontal' },
]

/**
 * Any list of songs: a letter dial to jump, a three-song wheel to choose, and
 * three actions. Nothing scrolls past the edge of the screen.
 */
export function SongBrowser({ tracks, playlistId, sorted = false }: SongBrowserProps) {
	const theme = useTheme()
	const haptic = useHapticFeedback()
	const play = usePlayerStore((s) => s.play)
	const currentId = usePlayerStore((s) => s.currentTrack?.id)
	const downloads = useDownloadStore((s) => s.downloadedTracks)

	const [index, setIndex] = useState(0)
	const [options, setOptions] = useState<Track | null>(null)

	const safeIndex = Math.min(index, Math.max(0, tracks.length - 1))
	const dial = useMemo(() => buildLetterIndex(tracks, (t) => t.title), [tracks])
	const showDial = sorted && tracks.length >= DIAL_FROM && dial.letters.length > 2
	const letterAt = Math.max(0, dial.letters.indexOf(letterOf(tracks[safeIndex]?.title ?? '')))
	const downloaded = useMemo(() => new Set(downloads.map((d) => d.id)), [downloads])

	const jumpToLetter = useCallback(
		(letterIndex: number) => {
			const letter = dial.letters[letterIndex]
			if (letter !== undefined) setIndex(dial.firstIndex[letter])
		},
		[dial]
	)

	const run = (action: Action) => {
		if (tracks.length === 0) return
		haptic.medium()
		if (action === 'play') play(tracks[0], tracks)
		else if (action === 'shuffle') {
			const order = shuffled(tracks)
			play(order[0], order)
		} else setOptions(tracks[safeIndex])
	}

	return (
		<View style={styles.fill}>
			{showDial && (
				<TripleWheel
					items={dial.letters}
					keyOf={(l) => l}
					direction="horizontal"
					itemSize={84}
					crossSize={52}
					index={letterAt}
					onIndexChange={jumpToLetter}
					label="Jump to letter"
					renderItem={(letter, focused) => (
						<Text
							style={[
								styles.letter,
								{
									color: focused ? theme.colors.textOnAccent : theme.colors.textPrimary,
									backgroundColor: focused ? theme.colors.accentPrimary : theme.colors.controlBackground,
								},
							]}
						>
							{letter}
						</Text>
					)}
				/>
			)}
			<FittedWheel
				items={tracks}
				keyOf={(t, i) => `${t.id}-${i}`}
				maxItemSize={104}
				index={safeIndex}
				onIndexChange={setIndex}
				showCounter
				label="Songs"
				onActivate={(track) => play(track, tracks)}
				onLongPress={(track) => setOptions(track)}
				renderItem={(track, focused) => (
					<WheelCard
						title={track.title}
						subtitle={track.artist}
						meta={track.duration > 0 ? formatTime(track.duration) : undefined}
						artwork={track.artwork}
						focused={focused}
						active={track.id === currentId}
						badge={downloaded.has(track.id) ? 'checkmark-circle' : undefined}
					/>
				)}
			/>
			<ChoiceRow choices={ACTIONS} onSelect={run} />
			<SongActions track={options} playlistId={playlistId} onClose={() => setOptions(null)} />
		</View>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1, gap: 10 },
	letter: {
		textAlign: 'center',
		fontSize: 18,
		fontWeight: '800',
		paddingVertical: 8,
		borderRadius: 16,
		overflow: 'hidden',
	},
})
