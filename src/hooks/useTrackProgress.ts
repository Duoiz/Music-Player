import { useEffect } from 'react'
import { useProgress, Event, State, useTrackPlayerEvents } from 'react-native-track-player'
import { usePlayerStore } from '../stores/playerStore'
import { useAutoPlaylistStore } from '../stores/autoPlaylistStore'
import { useEQStore } from '../stores/eqStore'
import { logFailure } from '../stores/apiLogStore'

/**
 * Custom hook that syncs TrackPlayer progress to our Zustand store
 * and provides real-time position/duration/buffered values.
 *
 * Uses TrackPlayer.useProgress() internally with a configurable update interval.
 */
export function useTrackProgress(updateInterval = 500) {
	const progress = useProgress(updateInterval)
	const setProgress = usePlayerStore((s) => s.setProgress)

	useEffect(() => {
		setProgress(progress.position, progress.duration, progress.buffered)
	}, [progress.position, progress.duration, progress.buffered, setProgress])

	return progress
}

/** the last song counted as played, so pausing and resuming doesn't count twice */
let countedTrackId: string | null = null

/**
 * Hook that listens for TrackPlayer playback state changes
 * and syncs them to the Zustand store. Mounted once at the app root.
 */
export function useTrackPlayerSync() {
	const setIsPlaying = usePlayerStore((s) => s.setIsPlaying)
	const setIsLoading = usePlayerStore((s) => s.setIsLoading)
	const setCurrentTrack = usePlayerStore((s) => s.setCurrentTrack)

	// keeps the mini player moving even when the full player has never been opened
	useTrackProgress(1000)

	useTrackPlayerEvents(
		[Event.PlaybackState, Event.PlaybackActiveTrackChanged, Event.PlaybackQueueEnded, Event.PlaybackError],
		async (event) => {
			if (event.type === Event.PlaybackState) {
				const state = event.state
				setIsPlaying(state === State.Playing)
				setIsLoading(state === State.Loading || state === State.Buffering)

				if (state === State.Playing) {
					const id = usePlayerStore.getState().currentTrack?.id
					if (id && id !== countedTrackId) {
						countedTrackId = id
						useAutoPlaylistStore.getState().recordPlay(id)
					}
					// the audio session exists now, so saved sound settings can attach to it
					if (useEQStore.getState().isEnabled) useEQStore.getState().syncEngine()
				}
			}

			if (event.type === Event.PlaybackActiveTrackChanged) {
				if (event.track) {
					const id = String(event.track.id ?? event.index)
					// prefer our own copy, which still has the album, genre and so on
					const known = usePlayerStore.getState().queue.find((t) => t.id === id)
					setCurrentTrack(
						known ?? {
							id,
							url: String(event.track.url ?? ''),
							title: String(event.track.title ?? 'Unknown'),
							artist: String(event.track.artist ?? 'Unknown'),
							artwork: String(event.track.artwork ?? ''),
							duration: Number(event.track.duration ?? 0),
						}
					)
				}
			}

			if (event.type === Event.PlaybackQueueEnded) {
				setIsPlaying(false)
			}

			if (event.type === Event.PlaybackError) {
				const error = logFailure('playback', new Error(`${event.code}: ${event.message}`))
				usePlayerStore.getState().setPlaybackError(error.message)
				setIsLoading(false)
			}
		}
	)
}
