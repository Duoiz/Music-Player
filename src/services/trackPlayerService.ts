import TrackPlayer, { Event, State } from 'react-native-track-player'

/**
 * Background playback service.
 * This is registered at the app entry point and handles remote events
 * (lock-screen controls, Bluetooth, notification taps, etc.)
 */
export async function PlaybackService() {
	TrackPlayer.addEventListener(Event.RemotePause, () => {
		TrackPlayer.pause()
	})

	TrackPlayer.addEventListener(Event.RemotePlay, () => {
		TrackPlayer.play()
	})

	TrackPlayer.addEventListener(Event.RemoteNext, () => {
		TrackPlayer.skipToNext()
	})

	TrackPlayer.addEventListener(Event.RemotePrevious, () => {
		TrackPlayer.skipToPrevious()
	})

	TrackPlayer.addEventListener(Event.RemoteSeek, (event) => {
		TrackPlayer.seekTo(event.position)
	})

	TrackPlayer.addEventListener(Event.RemoteStop, () => {
		TrackPlayer.reset()
	})

	// Another app (a call, navigation) wants the speaker
	let pausedByInterruption = false
	TrackPlayer.addEventListener(Event.RemoteDuck, async (event) => {
		// "permanent" also arrives with "paused", so it has to be checked first
		if (event.permanent) {
			pausedByInterruption = false
			await TrackPlayer.pause()
		} else if (event.paused) {
			const { state } = await TrackPlayer.getPlaybackState()
			if (state === State.Playing || state === State.Buffering) pausedByInterruption = true
			await TrackPlayer.pause()
		} else if (pausedByInterruption) {
			// the interruption is over: carry on, but only if the music was playing before it
			pausedByInterruption = false
			await TrackPlayer.play()
		}
	})
}
