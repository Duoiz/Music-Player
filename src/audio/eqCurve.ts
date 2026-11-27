/**
 * Pure equalizer maths shared by the store, the native bridge and the graph.
 * No React or native imports, so it can be tested on its own.
 */

export const EQ_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]

export const EQ_FREQUENCY_LABELS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k']

export const EQ_MIN_GAIN = -15
export const EQ_MAX_GAIN = 15

/** Band layout of builds that only have the old 5-band Android equalizer. */
export const LEGACY_FREQUENCIES = [60, 230, 910, 3600, 14000]

export function clampGain(gain: number): number {
	if (!Number.isFinite(gain)) return 0
	return Math.min(EQ_MAX_GAIN, Math.max(EQ_MIN_GAIN, gain))
}

/** Gain at `frequency`, interpolated on a logarithmic frequency axis. */
export function gainAtFrequency(frequencies: number[], gains: number[], frequency: number): number {
	const count = Math.min(frequencies.length, gains.length)
	if (count === 0) return 0
	if (frequency <= frequencies[0]) return gains[0]
	for (let i = 1; i < count; i++) {
		if (frequency <= frequencies[i]) {
			const t = Math.log(frequency / frequencies[i - 1]) / Math.log(frequencies[i] / frequencies[i - 1])
			return gains[i - 1] + (gains[i] - gains[i - 1]) * t
		}
	}
	return gains[count - 1]
}

/** Re-samples a curve defined on one set of frequencies onto another. */
export function resampleCurve(from: number[], gains: number[], to: number[]): number[] {
	return to.map((f) => Math.round(clampGain(gainAtFrequency(from, gains, f)) * 10) / 10)
}
