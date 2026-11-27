import React, { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'
import { Sheet } from './kit/Sheet'
import { ChoiceRow } from './kit/ChoiceRow'
import { TripleWheel } from './kit/TripleWheel'
import { useSheetColors } from './useSheetColors'
import { useAutoPlaylistStore } from '../stores/autoPlaylistStore'
import { useHapticFeedback } from '../hooks/useHapticFeedback'
import { effectiveMetadata } from '../utils/playlistGenerator'
import type { Song, Track } from '../types'

interface EditSongTagsModalProps {
	visible: boolean
	song: Song | Track | null
	onClose: () => void
}

const MOOD_TAGS = ['chill', 'study', 'night', 'party', 'workout', 'hype']

const LEVELS = [
	{ id: 'calm', label: 'Calm', icon: 'moon-outline' as const, energy: 2 },
	{ id: 'medium', label: 'Medium', icon: 'partly-sunny-outline' as const, energy: 5 },
	{ id: 'intense', label: 'Intense', icon: 'flame-outline' as const, energy: 9 },
]

type LevelId = (typeof LEVELS)[number]['id']

const levelOf = (energy: number): LevelId => (energy <= 3 ? 'calm' : energy <= 6 ? 'medium' : 'intense')

/** Tells the mix maker how a song feels, overriding its own estimate. */
export function EditSongTagsModal({ visible, song, onClose }: EditSongTagsModalProps) {
	const colors = useSheetColors()
	const haptic = useHapticFeedback()
	const updateSongMetadata = useAutoPlaylistStore((s) => s.updateSongMetadata)

	const [energy, setEnergy] = useState(5)
	const [tags, setTags] = useState<string[]>([])

	useEffect(() => {
		if (!song || !visible) return
		const track = { ...(song as Track), url: '', artwork: '' }
		const meta = effectiveMetadata(track, useAutoPlaylistStore.getState().songMetadata[song.id])
		setEnergy(meta.energy)
		setTags(meta.tags)
	}, [song, visible])

	if (!song) return null

	const toggle = (tag: string) => {
		haptic.selection()
		setTags((current) => (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]))
	}

	return (
		<Sheet visible={visible} title="How does it feel?" subtitle={`${song.title} · ${song.artist}`} onClose={onClose}>
			<ChoiceRow
				choices={LEVELS}
				value={levelOf(energy)}
				onSelect={(id) => setEnergy(LEVELS.find((l) => l.id === id)?.energy ?? 5)}
			/>
			<TripleWheel
				items={MOOD_TAGS}
				keyOf={(t) => t}
				direction="horizontal"
				itemSize={112}
				crossSize={64}
				initialIndex={1}
				label="Moods, tap to switch on or off"
				onActivate={toggle}
				renderItem={(tag) => {
					const on = tags.includes(tag)
					return (
						<Text
							style={[
								styles.tag,
								{
									color: on ? colors.onAccent : colors.text,
									backgroundColor: on ? colors.accent : colors.surfaceAlt,
								},
							]}
						>
							{on ? '✓ ' : ''}
							{tag}
						</Text>
					)
				}}
			/>
			<Pressable
				accessibilityRole="button"
				style={[styles.save, { backgroundColor: colors.accent }]}
				onPress={() => {
					haptic.notification('success')
					updateSongMetadata(song.id, { energy, tags })
					onClose()
				}}
			>
				<Text style={[styles.saveText, { color: colors.onAccent }]}>Save</Text>
			</Pressable>
		</Sheet>
	)
}

const styles = StyleSheet.create({
	tag: {
		textAlign: 'center',
		textTransform: 'capitalize',
		fontSize: 15,
		fontWeight: '700',
		paddingVertical: 14,
		borderRadius: 18,
		overflow: 'hidden',
	},
	save: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
	saveText: { fontSize: 16, fontWeight: '800' },
})
