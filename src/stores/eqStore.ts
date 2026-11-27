import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { EQBand, BeatPulseConfig } from '../types'
import { DEFAULT_EQ_BANDS, EQ_PRESETS } from '../constants/eqPresets'
import { EQ_FREQUENCIES, LEGACY_FREQUENCIES, clampGain, resampleCurve } from '../audio/eqCurve'
import { applyAudioFx, type FxEngine } from '../services/audioFx'

export const DEFAULT_BEAT_PULSE_CONFIG: BeatPulseConfig = {
	enabled: true,
	type: 'radial',
	colorMode: 'cyber-violet',
	intensity: 'dynamic',
	trigger: 'sub-bass',
	visualizerMode: 'radial',
	sizeScale: 1.0,
	barCount: 36,
}

interface EQStore {
	// State
	bands: EQBand[]
	activePreset: string
	isEnabled: boolean
	/** extra low-end punch, 0 to 1 */
	punch: number
	/** what the device is actually using; not persisted */
	engine: FxEngine
	beatPulse: BeatPulseConfig

	// Actions
	setBandGain: (index: number, gain: number) => void
	setPunch: (punch: number) => void
	applyPreset: (presetId: string) => void
	resetEQ: () => void
	toggleEQ: () => void
	/** push the current settings to the audio session again */
	syncEngine: () => Promise<void>
	setBeatPulseConfig: (config: Partial<BeatPulseConfig>) => void
}

const withGains = (gains: number[]): EQBand[] =>
	DEFAULT_EQ_BANDS.map((band, i) => ({ ...band, gain: clampGain(gains[i] ?? 0) }))

export const useEQStore = create<EQStore>()(
	persist(
		(set, get) => ({
			bands: withGains([]),
			activePreset: 'flat',
			isEnabled: false,
			punch: 0,
			engine: 'off',
			beatPulse: { ...DEFAULT_BEAT_PULSE_CONFIG },

			// Touching any sound control switches the equalizer on, so changes are always audible.
			setBandGain: (index, gain) => {
				const bands = get().bands.map((band, i) => (i === index ? { ...band, gain: clampGain(gain) } : band))
				set({ bands, activePreset: 'custom', isEnabled: true })
				get().syncEngine()
			},

			setPunch: (punch) => {
				set({ punch: Math.min(1, Math.max(0, punch)), activePreset: 'custom', isEnabled: true })
				get().syncEngine()
			},

			applyPreset: (presetId) => {
				const preset = EQ_PRESETS.find((p) => p.id === presetId)
				if (!preset) return
				set({
					bands: withGains(preset.bands),
					punch: preset.punch,
					activePreset: presetId,
					isEnabled: true,
				})
				get().syncEngine()
			},

			resetEQ: () => {
				set({ bands: withGains([]), punch: 0, activePreset: 'flat' })
				get().syncEngine()
			},

			toggleEQ: () => {
				set({ isEnabled: !get().isEnabled })
				get().syncEngine()
			},

			syncEngine: async () => {
				const { isEnabled, bands, punch } = get()
				const engine = await applyAudioFx({ enabled: isEnabled, gains: bands.map((b) => b.gain), punch })
				set({ engine })
			},

			setBeatPulseConfig: (config) => {
				set({ beatPulse: { ...get().beatPulse, ...config } })
			},
		}),
		{
			name: 'equalizer-storage',
			storage: createJSONStorage(() => AsyncStorage),
			version: 1,
			partialize: ({ engine: _engine, ...state }) => state,
			// version 0 saved five bands; stretch that curve over the ten new ones
			migrate: (persisted, version) => {
				const state = persisted as Partial<EQStore>
				if (version < 1 && state.bands && state.bands.length !== EQ_FREQUENCIES.length) {
					const old = state.bands.map((b) => b.gain)
					state.bands = withGains(resampleCurve(LEGACY_FREQUENCIES, old, EQ_FREQUENCIES))
					state.activePreset = 'custom'
				}
				return state as EQStore
			},
			// saved settings must reach the audio engine on every launch, not only after an edit
			onRehydrateStorage: () => (state) => {
				if (state?.isEnabled) state.syncEngine()
			},
		}
	)
)
