import { create } from 'zustand'
import TrackPlayer, { RepeatMode as TPRepeatMode } from 'react-native-track-player'
import type { Track, RepeatMode } from '../types'
import { useDownloadStore } from './downloadStore'
import { logFailure, useApiLogStore } from './apiLogStore'
import { API_BASE_URL } from '../services/api'
import { resolveTrackUrl } from '../utils/trackSource'
import { shuffled, stepIndex, windowQueue } from '../utils/queue'

interface PlayerStore {
	// State
	currentTrack: Track | null
	queue: Track[]
	isPlaying: boolean
	isLoading: boolean
	position: number
	duration: number
	buffered: number
	volume: number
	repeatMode: RepeatMode
	shuffleEnabled: boolean
	/** plain-language description of the last playback problem */
	playbackError: string | null

	// Actions
	play: (track?: Track, newQueue?: Track[]) => Promise<void>
	pause: () => Promise<void>
	resume: () => Promise<void>
	next: () => Promise<void>
	previous: () => Promise<void>
	seekTo: (position: number) => Promise<void>
	setVolume: (volume: number) => Promise<void>
	addToQueue: (track: Track) => Promise<void>
	removeFromQueue: (index: number) => Promise<void>
	clearQueue: () => Promise<void>
	setRepeatMode: (mode: RepeatMode) => void
	toggleShuffle: () => Promise<void>
	dismissError: () => void

	// Internal state setters (called by TrackPlayer event listeners)
	setPosition: (position: number) => void
	setDuration: (duration: number) => void
	setProgress: (position: number, duration: number, buffered: number) => void
	setIsPlaying: (isPlaying: boolean) => void
	setIsLoading: (isLoading: boolean) => void
	setCurrentTrack: (track: Track | null) => void
	setBuffered: (buffered: number) => void
	setPlaybackError: (message: string | null) => void
}

/**
 * Convert our RepeatMode to TrackPlayer's RepeatMode.
 */
function toTPRepeatMode(mode: RepeatMode): TPRepeatMode {
	switch (mode) {
		case 'off':
			return TPRepeatMode.Off
		case 'one':
			return TPRepeatMode.Track
		case 'all':
			return TPRepeatMode.Queue
	}
}

/** Gives every track an address up front, so the player can move through the queue by itself. */
function withUrls(tracks: Track[]): Track[] {
	const { getLocalUri } = useDownloadStore.getState()
	return tracks
		.map((t) => ({ ...t, url: resolveTrackUrl(t, getLocalUri(t.id), API_BASE_URL) }))
		.filter((t) => t.url)
}

const toNative = (t: Track) => ({
	id: t.id,
	url: t.url,
	title: t.title,
	artist: t.artist,
	artwork: t.artwork,
	duration: t.duration,
})

/** the queue order from before shuffle was switched on */
let unshuffled: Track[] | null = null

export const usePlayerStore = create<PlayerStore>((set, get) => {
	/** Replaces everything after the current song, in the app and in the native player. */
	const replaceUpcoming = async (upcoming: Track[]) => {
		const { queue, currentTrack } = get()
		const at = queue.findIndex((t) => t.id === currentTrack?.id)
		if (at < 0) return
		set({ queue: [...queue.slice(0, at + 1), ...upcoming] })
		await TrackPlayer.removeUpcomingTracks()
		if (upcoming.length > 0) await TrackPlayer.add(upcoming.map(toNative))
	}

	const jumpTo = async (index: number) => {
		const track = get().queue[index]
		if (!track) return
		set({ currentTrack: track, position: 0, playbackError: null })
		await TrackPlayer.skip(index)
		await TrackPlayer.play()
	}

	const step = async (direction: 1 | -1) => {
		const { queue, currentTrack, repeatMode } = get()
		const at = queue.findIndex((t) => t.id === currentTrack?.id)
		const target = stepIndex(at, direction, queue.length, repeatMode === 'all')
		if (target !== null) await jumpTo(target)
		else if (direction === -1) await TrackPlayer.seekTo(0)
	}

	/** Player calls can fail (service not ready, bad file); report instead of crashing. */
	const guarded = async (work: () => Promise<void>) => {
		try {
			await work()
		} catch (error) {
			set({ isLoading: false, playbackError: logFailure('playback', error).message })
		}
	}

	return {
		// Initial state
		currentTrack: null,
		queue: [],
		isPlaying: false,
		isLoading: false,
		position: 0,
		duration: 0,
		buffered: 0,
		volume: 1.0,
		repeatMode: 'off',
		shuffleEnabled: false,
		playbackError: null,

		// Play a track (or resume if no track provided), optionally setting the category queue
		play: (track, newQueue) =>
			guarded(async () => {
				if (!track) {
					await TrackPlayer.play()
					set({ isPlaying: true })
					return
				}

				set({ isLoading: true, playbackError: null })
				const existing = get().queue
				const source = newQueue?.length
					? newQueue
					: existing.some((t) => t.id === track.id)
						? existing
						: [track]

				const playable = withUrls(source)
				const found = playable.findIndex((t) => t.id === track.id)
				if (found < 0) throw new Error(`Playback failed: no file for track ${track.id}`)

				const sameQueue =
					playable.length === existing.length && playable.every((t, i) => t.id === existing[i].id)
				if (sameQueue) {
					await jumpTo(found)
				} else {
					const loaded = windowQueue(playable, found)
					unshuffled = null
					let items = loaded.items
					let index = loaded.index
					if (get().shuffleEnabled) {
						// the chosen song first, everything else in random order
						unshuffled = items
						items = [items[index], ...shuffled(items.filter((_, i) => i !== index))]
						index = 0
					}
					set({ queue: items, currentTrack: items[index], position: 0 })
					await TrackPlayer.reset()
					await TrackPlayer.add(items.map(toNative))
					if (index > 0) await TrackPlayer.skip(index)
					await TrackPlayer.setRepeatMode(toTPRepeatMode(get().repeatMode))
					await TrackPlayer.play()
				}
				useApiLogStore.getState().recordSuccess('playback', 0)
				set({ isPlaying: true, isLoading: false })
			}),

		pause: () =>
			guarded(async () => {
				await TrackPlayer.pause()
				set({ isPlaying: false })
			}),

		resume: () =>
			guarded(async () => {
				await TrackPlayer.play()
				set({ isPlaying: true })
			}),

		next: () => guarded(() => step(1)),

		previous: () =>
			guarded(async () => {
				// If past 3 seconds, restart the current track
				if (get().position > 3) await TrackPlayer.seekTo(0)
				else await step(-1)
			}),

		seekTo: (position) =>
			guarded(async () => {
				await TrackPlayer.seekTo(position)
				set({ position })
			}),

		setVolume: (volume) =>
			guarded(async () => {
				await TrackPlayer.setVolume(volume)
				set({ volume })
			}),

		addToQueue: (track) =>
			guarded(async () => {
				const [playable] = withUrls([track])
				if (!playable) return
				set({ queue: [...get().queue, playable] })
				await TrackPlayer.add(toNative(playable))
			}),

		removeFromQueue: (index) =>
			guarded(async () => {
				const queue = [...get().queue]
				queue.splice(index, 1)
				set({ queue })
				await TrackPlayer.remove(index)
			}),

		clearQueue: () =>
			guarded(async () => {
				unshuffled = null
				set({ queue: [], currentTrack: null, isPlaying: false, position: 0, duration: 0 })
				await TrackPlayer.reset()
			}),

		setRepeatMode: (mode) => {
			set({ repeatMode: mode })
			guarded(async () => {
				await TrackPlayer.setRepeatMode(toTPRepeatMode(mode))
			})
		},

		// Shuffling reorders what comes next, so lock-screen controls follow the same order.
		toggleShuffle: () =>
			guarded(async () => {
				const enabled = !get().shuffleEnabled
				set({ shuffleEnabled: enabled })
				const { queue, currentTrack } = get()
				const at = queue.findIndex((t) => t.id === currentTrack?.id)
				if (at < 0) return
				if (enabled) {
					unshuffled = queue
					await replaceUpcoming(shuffled(queue.slice(at + 1)))
				} else if (unshuffled) {
					const from = unshuffled.findIndex((t) => t.id === currentTrack?.id)
					const played = new Set(queue.slice(0, at + 1).map((t) => t.id))
					const rest = unshuffled.slice(from + 1).filter((t) => !played.has(t.id))
					unshuffled = null
					await replaceUpcoming(rest)
				}
			}),

		dismissError: () => set({ playbackError: null }),

		// Internal setters
		setPosition: (position) => set({ position }),
		setDuration: (duration) => set({ duration }),
		setProgress: (position, duration, buffered) => set({ position, duration, buffered }),
		setIsPlaying: (isPlaying) => set({ isPlaying }),
		setIsLoading: (isLoading) => set({ isLoading }),
		setCurrentTrack: (currentTrack) => set({ currentTrack }),
		setBuffered: (buffered) => set({ buffered }),
		setPlaybackError: (playbackError) => set({ playbackError }),
	}
})
