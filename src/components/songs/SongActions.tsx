import React, { useState } from 'react'
import { Sheet } from '../kit/Sheet'
import { ChoiceRow, Choice } from '../kit/ChoiceRow'
import { PlaylistModal } from '../PlaylistModal'
import { EditSongTagsModal } from '../EditSongTagsModal'
import { useDownloadStore, selectIsDownloaded } from '../../stores/downloadStore'
import { usePlaylistStore } from '../../stores/playlistStore'
import { usePlayerStore } from '../../stores/playerStore'
import { downloadSong, deleteDownloadedSong } from '../../services/downloadService'
import { isLocalTrackId } from '../../utils/trackSource'
import type { Track } from '../../types'

type Action = 'playlist' | 'mood' | 'download' | 'remove-download' | 'queue' | 'remove'

interface SongActionsProps {
	track: Track | null
	/** set when the song is being shown inside this playlist */
	playlistId?: string
	onClose: () => void
}

/** The three things you can do with a song. */
export function SongActions({ track, playlistId, onClose }: SongActionsProps) {
	const downloaded = useDownloadStore((s) => (track ? selectIsDownloaded(s, track.id) : false))
	const progress = useDownloadStore((s) => (track ? s.activeDownloads[track.id] : undefined))
	const [step, setStep] = useState<'menu' | 'playlist' | 'mood'>('menu')

	const close = () => {
		setStep('menu')
		onClose()
	}

	if (!track) return null

	const third: Choice<Action> = playlistId
		? { id: 'remove', label: 'Remove', icon: 'remove-circle-outline', hint: 'From this playlist' }
		: isLocalTrackId(track.id)
			? { id: 'queue', label: 'Queue', icon: 'play-skip-forward-outline', hint: 'Play later' }
			: downloaded
				? { id: 'remove-download', label: 'Delete', icon: 'trash-outline', hint: 'The offline copy' }
				: {
						id: 'download',
						label: progress === undefined ? 'Download' : `${Math.round(progress * 100)}%`,
						icon: 'download-outline',
						hint: 'Play offline',
					}

	const choices: Choice<Action>[] = [
		{ id: 'playlist', label: 'Playlist', icon: 'list-outline', hint: 'Add to one' },
		{ id: 'mood', label: 'Mood', icon: 'happy-outline', hint: 'For smart mixes' },
		third,
	]

	const run = (action: Action) => {
		if (action === 'playlist') return setStep('playlist')
		if (action === 'mood') return setStep('mood')
		if (action === 'download') downloadSong(track)
		else if (action === 'remove-download') deleteDownloadedSong(track.id)
		else if (action === 'queue') usePlayerStore.getState().addToQueue(track)
		else if (playlistId) usePlaylistStore.getState().removeTrackFromPlaylist(playlistId, track.id)
		close()
	}

	return (
		<>
			<Sheet visible={step === 'menu'} title={track.title} subtitle={track.artist} onClose={close}>
				<ChoiceRow choices={choices} onSelect={run} />
			</Sheet>
			<PlaylistModal visible={step === 'playlist'} song={track} onClose={close} />
			<EditSongTagsModal visible={step === 'mood'} song={track} onClose={close} />
		</>
	)
}
