import { NativeModules, Platform } from 'react-native'
import { EQ_FREQUENCIES, LEGACY_FREQUENCIES, resampleCurve } from '../audio/eqCurve'
import { logFailure } from '../stores/apiLogStore'

const { AudioFx, TrackPlayerModule } = NativeModules

/**
 * - dynamics: 10-band engine with a limiter (new builds, Android 9+)
 * - equalizer: the device equalizer driven by the new module
 * - legacy: older builds that only have the 5-band equalizer
 * - waiting: no audio session yet; settings apply when playback starts
 * - unavailable: this device or build cannot change the sound
 */
export type FxEngine = 'dynamics' | 'equalizer' | 'legacy' | 'off' | 'waiting' | 'unavailable'

export interface FxSettings {
	enabled: boolean
	/** 10 gains in dB, matching EQ_FREQUENCIES */
	gains: number[]
	/** 0 to 1 */
	punch: number
}

async function applyNow({ enabled, gains, punch }: FxSettings): Promise<FxEngine> {
	if (Platform.OS !== 'android') return 'unavailable'

	if (AudioFx?.apply && TrackPlayerModule?.getAudioSessionId) {
		const session: number = await TrackPlayerModule.getAudioSessionId()
		if (!session) return 'waiting'
		return await AudioFx.apply(session, enabled, EQ_FREQUENCIES, gains, punch)
	}

	if (TrackPlayerModule?.setEqualizerEnabled) {
		await TrackPlayerModule.setEqualizerEnabled(enabled)
		if (!enabled) return 'off'
		await TrackPlayerModule.setEqualizerBands(resampleCurve(EQ_FREQUENCIES, gains, LEGACY_FREQUENCIES))
		return 'legacy'
	}

	throw new Error('Equalizer not available on native module')
}

let pending: FxSettings | null = null
let running: Promise<FxEngine> | null = null

/**
 * Applies the newest settings. Calls made while one is in flight (such as while
 * dragging a band) collapse into a single follow-up, so they can't land out of order.
 */
export function applyAudioFx(settings: FxSettings): Promise<FxEngine> {
	pending = settings
	if (!running) {
		running = (async () => {
			let engine: FxEngine = 'unavailable'
			while (pending) {
				const next = pending
				pending = null
				try {
					engine = await applyNow(next)
				} catch (error) {
					logFailure('audiofx', error)
					engine = 'unavailable'
				}
			}
			running = null
			return engine
		})()
	}
	return running
}
