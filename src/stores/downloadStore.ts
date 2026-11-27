import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { fileStorage } from '../services/fileStorage'
import type { Track } from '../types'

export interface DownloadedTrack extends Track {
	localFileUri: string
	downloadedAt: number
}

interface DownloadStore {
	downloadedTracks: DownloadedTrack[]
	addDownloadedTrack: (track: DownloadedTrack) => void
	removeDownloadedTrack: (id: string) => void
	isDownloaded: (id: string) => boolean
	getLocalUri: (id: string) => string | undefined
	/** progress of downloads running right now; never saved */
	activeDownloads: Record<string, number>
	setDownloadProgress: (id: string, progress: number) => void
	removeActiveDownload: (id: string) => void
}

export const useDownloadStore = create<DownloadStore>()(
	persist(
		(set, get) => ({
			downloadedTracks: [],
			activeDownloads: {},
			setDownloadProgress: (id, progress) =>
				set((state) => ({
					activeDownloads: { ...state.activeDownloads, [id]: progress },
				})),
			removeActiveDownload: (id) =>
				set((state) => {
					const newActive = { ...state.activeDownloads }
					delete newActive[id]
					return { activeDownloads: newActive }
				}),
			addDownloadedTrack: (track) =>
				set((state) => ({
					// replace an older copy of the same song
					downloadedTracks: [...state.downloadedTracks.filter((t) => t.id !== track.id), track],
				})),
			removeDownloadedTrack: (id) =>
				set((state) => ({
					downloadedTracks: state.downloadedTracks.filter((t) => t.id !== id),
				})),
			isDownloaded: (id) => get().downloadedTracks.some((t) => t.id === id),
			getLocalUri: (id) => get().downloadedTracks.find((t) => t.id === id)?.localFileUri,
		}),
		{
			name: 'download-storage',
			storage: fileStorage(),
			// saved progress used to leave songs stuck at "45%" after the app was closed
			partialize: (s) => ({ downloadedTracks: s.downloadedTracks }),
			merge: (persisted, current) => ({
				...current,
				downloadedTracks: (persisted as Partial<DownloadStore> | undefined)?.downloadedTracks ?? [],
			}),
		}
	)
)

// O(1) "is this id downloaded?" lookup. The Set is rebuilt only when the
// downloadedTracks array reference changes, so hundreds of list rows can each
// subscribe without every row scanning the array on every store update.
const downloadedIdCache = new WeakMap<DownloadedTrack[], Set<string>>()

export function selectIsDownloaded(
	state: { downloadedTracks: DownloadedTrack[] },
	id: string
): boolean {
	let ids = downloadedIdCache.get(state.downloadedTracks)
	if (!ids) {
		ids = new Set(state.downloadedTracks.map((t) => t.id))
		downloadedIdCache.set(state.downloadedTracks, ids)
	}
	return ids.has(id)
}
