import { EQ_FREQUENCIES, EQ_FREQUENCY_LABELS } from '../audio/eqCurve'

export { EQ_FREQUENCIES, EQ_FREQUENCY_LABELS, EQ_MIN_GAIN, EQ_MAX_GAIN } from '../audio/eqCurve'

export interface EqPresetDefinition {
	id: string
	name: string
	icon: string
	/** gain in dB for each of the 10 bands, 31 Hz to 16 kHz */
	bands: number[]
	/** extra low-end punch, 0 to 1 */
	punch: number
}

export interface EqPresetGroup {
	id: 'low' | 'voice' | 'detail'
	name: string
	presets: EqPresetDefinition[]
}

/** Three families of three, so the picker never shows more than three choices. */
export const EQ_PRESET_GROUPS: EqPresetGroup[] = [
	{
		id: 'low',
		name: 'Low end',
		presets: [
			{ id: 'bass_boost', name: 'Bass', icon: 'volume-high', bands: [10, 9, 7, 4, 1, 0, 0, 0, 1, 2], punch: 0.7 },
			{ id: 'electronic', name: 'Club', icon: 'headset', bands: [8, 7, 4, 0, -3, -1, 1, 3, 6, 6], punch: 0.5 },
			{ id: 'rock', name: 'Rock', icon: 'flash', bands: [6, 5, 4, 1, -2, -1, 2, 5, 6, 6], punch: 0.3 },
		],
	},
	{
		id: 'voice',
		name: 'Voice',
		presets: [
			{ id: 'vocal', name: 'Vocal', icon: 'mic', bands: [-5, -4, -2, 1, 5, 6, 5, 3, 1, 0], punch: 0 },
			{ id: 'pop', name: 'Pop', icon: 'star', bands: [-1, 1, 3, 5, 5, 3, 1, -1, -1, -1], punch: 0.15 },
			{ id: 'spoken', name: 'Spoken', icon: 'chatbubble', bands: [-8, -6, -3, 2, 5, 5, 4, 2, -1, -3], punch: 0 },
		],
	},
	{
		id: 'detail',
		name: 'Detail',
		presets: [
			{ id: 'jazz', name: 'Jazz', icon: 'musical-notes', bands: [5, 4, 2, 3, -2, -2, 0, 2, 4, 5], punch: 0.1 },
			{ id: 'classical', name: 'Classical', icon: 'radio', bands: [5, 4, 3, 1, 0, 0, -1, 2, 4, 5], punch: 0 },
			{ id: 'sparkle', name: 'Sparkle', icon: 'sunny', bands: [0, 0, 0, 0, 0, 1, 3, 6, 8, 9], punch: 0 },
		],
	},
]

export const FLAT_PRESET: EqPresetDefinition = {
	id: 'flat',
	name: 'Flat',
	icon: 'remove',
	bands: EQ_FREQUENCIES.map(() => 0),
	punch: 0,
}

export const EQ_PRESETS: EqPresetDefinition[] = [FLAT_PRESET, ...EQ_PRESET_GROUPS.flatMap((g) => g.presets)]

export const DEFAULT_EQ_BANDS = EQ_FREQUENCIES.map((frequency, i) => ({
	frequency,
	gain: 0,
	label: EQ_FREQUENCY_LABELS[i],
}))
