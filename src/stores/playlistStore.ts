import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { fileStorage } from '../services/fileStorage'
import { dedupeTracks } from '../utils/dedupe'
import type { Track } from '../types'

export interface Playlist {
	id: string
	name: string
	tracks: Track[]
}

interface PlaylistStore {
	playlists: Playlist[]
	/** returns the new playlist's id */
	createPlaylist: (name: string, tracks?: Track[]) => string
	deletePlaylist: (id: string) => void
	renamePlaylist: (id: string, name: string) => void
	addTrackToPlaylist: (playlistId: string, track: Track) => void
	removeTrackFromPlaylist: (playlistId: string, trackId: string) => void
}

/** "Mix", "Mix 2", "Mix 3": saving the same name twice stays tellable apart. */
function uniqueName(name: string, playlists: Playlist[]): string {
	const taken = new Set(playlists.map((p) => p.name.toLowerCase()))
	if (!taken.has(name.toLowerCase())) return name
	let n = 2
	while (taken.has(`${name} ${n}`.toLowerCase())) n++
	return `${name} ${n}`
}

export const usePlaylistStore = create<PlaylistStore>()(
	persist(
		(set, get) => ({
			playlists: [],
			createPlaylist: (name, tracks = []) => {
				const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
				set({
					playlists: [
						...get().playlists,
						{ id, name: uniqueName(name, get().playlists), tracks: dedupeTracks(tracks).unique },
					],
				})
				return id
			},
			deletePlaylist: (id) =>
				set((state) => ({
					playlists: state.playlists.filter((p) => p.id !== id),
				})),
			renamePlaylist: (id, name) =>
				set((state) => ({
					playlists: state.playlists.map((p) =>
						p.id === id ? { ...p, name } : p
					),
				})),
			addTrackToPlaylist: (playlistId, track) =>
				set((state) => ({
					playlists: state.playlists.map((p) =>
						// the same song from another source counts as already there
						p.id === playlistId ? { ...p, tracks: dedupeTracks([...p.tracks, track]).unique } : p
					),
				})),
			removeTrackFromPlaylist: (playlistId, trackId) =>
				set((state) => ({
					playlists: state.playlists.map((p) => {
						if (p.id === playlistId) {
							return {
								...p,
								tracks: p.tracks.filter((t) => t.id !== trackId),
							}
						}
						return p
					}),
				})),
		}),
		{
			name: 'playlist-storage',
			storage: fileStorage(),
		}
	)
)
