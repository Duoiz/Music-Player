import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { scanDeviceAudio, type ScanStatus } from '../services/mediaScannerService'
import { fileStorage } from '../services/fileStorage'
import { useAutoPlaylistStore } from './autoPlaylistStore'
import { dedupeTracks } from '../utils/dedupe'
import type { Track } from '../types'

interface DeviceMediaStore {
	/** one entry per song, sorted by title */
	deviceTracks: Track[]
	/** extra copies of those songs, kept out of the lists */
	duplicates: Track[]
	isScanning: boolean
	lastScannedAt: number | null
	/** outcome of the latest scan; not saved */
	status: ScanStatus | null
	message: string | null

	scanTracks: () => Promise<void>
	clearTracks: () => void
}

export const useDeviceMediaStore = create<DeviceMediaStore>()(
	persist(
		(set, get) => ({
			deviceTracks: [],
			duplicates: [],
			isScanning: false,
			lastScannedAt: null,
			status: null,
			message: null,

			scanTracks: async () => {
				if (get().isScanning) return
				set({ isScanning: true, status: null, message: null })
				const result = await scanDeviceAudio()
				if (result.status !== 'ok') {
					// a failed scan never wipes the library we already have
					set({ isScanning: false, status: result.status, message: result.message ?? null })
					return
				}
				const { unique, duplicates } = dedupeTracks(result.tracks)
				unique.sort((a, b) => a.title.localeCompare(b.title))
				useAutoPlaylistStore.getState().batchEnsureMetadata(unique)
				set({
					deviceTracks: unique,
					duplicates,
					lastScannedAt: Date.now(),
					isScanning: false,
					status: 'ok',
				})
			},

			clearTracks: () => set({ deviceTracks: [], duplicates: [], lastScannedAt: null, status: null }),
		}),
		{
			name: 'device-media-storage',
			storage: fileStorage(),
			// "scanning" must never be saved: an interrupted scan used to disable the button for good
			partialize: (s) => ({
				deviceTracks: s.deviceTracks,
				duplicates: s.duplicates,
				lastScannedAt: s.lastScannedAt,
			}),
			merge: (persisted, current) => {
				const saved = (persisted ?? {}) as Partial<DeviceMediaStore>
				return {
					...current,
					deviceTracks: saved.deviceTracks ?? [],
					duplicates: saved.duplicates ?? [],
					lastScannedAt: saved.lastScannedAt ?? null,
				}
			},
		}
	)
)
