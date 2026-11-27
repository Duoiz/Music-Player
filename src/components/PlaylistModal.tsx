import React, { useState } from 'react'
import { StyleSheet, Text, TextInput, View, Pressable } from 'react-native'
import { Sheet } from './kit/Sheet'
import { TripleWheel } from './kit/TripleWheel'
import { WheelCard } from './kit/WheelCard'
import { useSheetColors } from './useSheetColors'
import { usePlaylistStore } from '../stores/playlistStore'
import type { Track, Song } from '../types'

interface PlaylistModalProps {
	visible: boolean
	onClose: () => void
	/** the song to add; leave out to just create a playlist */
	song: Song | Track | null
}

const toTrack = (song: Song | Track): Track => ({
	...(song as Track),
	url: 'url' in song ? song.url : '',
	artwork: 'thumbnail' in song ? song.thumbnail : song.artwork,
})

export function PlaylistModal({ visible, onClose, song }: PlaylistModalProps) {
	const colors = useSheetColors()
	const playlists = usePlaylistStore((s) => s.playlists)
	const createPlaylist = usePlaylistStore((s) => s.createPlaylist)
	const addTrackToPlaylist = usePlaylistStore((s) => s.addTrackToPlaylist)
	const [name, setName] = useState('')

	const close = () => {
		setName('')
		onClose()
	}

	const create = () => {
		if (!name.trim()) return
		createPlaylist(name.trim(), song ? [toTrack(song)] : [])
		close()
	}

	return (
		<Sheet
			visible={visible}
			title={song ? 'Add to playlist' : 'New playlist'}
			subtitle={song?.title}
			onClose={close}
		>
			{song && playlists.length > 0 && (
				<TripleWheel
					items={playlists}
					keyOf={(p) => p.id}
					itemSize={72}
					label="Playlists"
					onActivate={(playlist) => {
						addTrackToPlaylist(playlist.id, toTrack(song))
						close()
					}}
					renderItem={(p, focused) => (
						<WheelCard
							title={p.name}
							subtitle={`${p.tracks.length} song${p.tracks.length === 1 ? '' : 's'}`}
							meta={focused ? 'Tap to add' : undefined}
							icon="list"
							focused={focused}
						/>
					)}
				/>
			)}
			<View style={styles.row}>
				<TextInput
					style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
					placeholder="New playlist name"
					placeholderTextColor={colors.textMuted}
					value={name}
					onChangeText={setName}
					onSubmitEditing={create}
					autoFocus={!song}
				/>
				<Pressable
					accessibilityRole="button"
					onPress={create}
					disabled={!name.trim()}
					style={[styles.button, { backgroundColor: colors.accent, opacity: name.trim() ? 1 : 0.4 }]}
				>
					<Text style={[styles.buttonText, { color: colors.onAccent }]}>Create</Text>
				</Pressable>
			</View>
		</Sheet>
	)
}

const styles = StyleSheet.create({
	row: { flexDirection: 'row', gap: 10 },
	input: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontSize: 16 },
	button: { minHeight: 48, borderRadius: 14, paddingHorizontal: 18, justifyContent: 'center' },
	buttonText: { fontSize: 15, fontWeight: '700' },
})
