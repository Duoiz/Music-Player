/** Sorts a library into artists or albums, and into health categories. Pure. */

export interface Groupable {
	title: string
	artist: string
	album?: string
	folder?: string
}

export interface Group<T> {
	name: string
	tracks: T[]
}

const UNTAGGED_ALBUM = /^(unknown album|device storage)?$/i

export function groupTracks<T extends Groupable>(tracks: T[], by: 'artist' | 'album'): Group<T>[] {
	const groups = new Map<string, Group<T>>()
	for (const track of tracks) {
		const album = track.album && !UNTAGGED_ALBUM.test(track.album) ? track.album : undefined
		// untagged songs are grouped by the folder they sit in
		const name = by === 'artist' ? track.artist || 'Unknown Artist' : (album ?? track.folder ?? 'Other songs')
		const key = name.trim().toLowerCase()
		const group = groups.get(key)
		if (group) group.tracks.push(track)
		else groups.set(key, { name: name.trim(), tracks: [track] })
	}
	return Array.from(groups.values()).sort((a, b) => a.name.localeCompare(b.name))
}
