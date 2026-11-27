/** Finds the same song stored more than once. Pure, so it can be tested on its own. */

export interface Comparable {
	id: string
	title: string
	artist: string
	duration: number
	artwork?: string
	album?: string
	size?: number
}

/** copies of one recording rarely differ by more than this many seconds */
const DURATION_TOLERANCE = 3

const NOISE = /[([{][^)\]}]*\b(official|video|audio|lyrics?|visualizer|hd|hq|4k|m\/?v)\b[^)\]}]*[)\]}]/gi

export function normalizeTitle(title: string): string {
	return title
		.toLowerCase()
		.replace(/\.(mp3|m4a|aac|flac|wav|ogg|opus)$/i, '')
		.replace(NOISE, ' ')
		.replace(/^\s*\d{1,3}\s*[-._)]\s+/, '') // leading track number, as in "01 - Name"
		.replace(/\s*\(\d\)\s*$/, '') // "(1)" added to repeat downloads
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()
}

export function normalizeArtist(artist: string): string {
	const name = artist
		.toLowerCase()
		.replace(/\s*-\s*topic$/, '')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()
	return /^(unknown( artist)?|local device|offline audio)$/.test(name) ? '' : name
}

/** Higher is the better copy to keep. */
function quality(track: Comparable): number {
	return (
		(normalizeArtist(track.artist) ? 8 : 0) +
		(track.artwork ? 4 : 0) +
		(track.album && !/^(unknown album|device storage)$/i.test(track.album) ? 2 : 0) +
		(/^local_\d+$/.test(track.id) ? 1 : 0) +
		Math.min(0.9, (track.size ?? 0) / 100_000_000)
	)
}

export interface DedupeResult<T> {
	unique: T[]
	/** extra copies that were set aside */
	duplicates: T[]
}

export function dedupeTracks<T extends Comparable>(tracks: T[]): DedupeResult<T> {
	const groups = new Map<string, number[]>()
	const unique: (T | null)[] = []
	const duplicates: T[] = []
	const seenIds = new Set<string>()

	for (const track of tracks) {
		if (seenIds.has(track.id)) continue
		seenIds.add(track.id)

		const title = normalizeTitle(track.title)
		const artist = normalizeArtist(track.artist)
		// without a title there is nothing reliable to compare
		const key = title ? title : `id:${track.id}`
		const candidates = groups.get(key) ?? []

		const matchAt = candidates.find((index) => {
			const other = unique[index] as T
			const otherArtist = normalizeArtist(other.artist)
			const sameLength = Math.abs((other.duration || 0) - (track.duration || 0)) <= DURATION_TOLERANCE
			if (artist && otherArtist) return artist === otherArtist && sameLength
			// an untagged copy only matches when the length is known and agrees
			return track.duration > 0 && other.duration > 0 && sameLength
		})

		if (matchAt === undefined) {
			groups.set(key, [...candidates, unique.length])
			unique.push(track)
			continue
		}
		const existing = unique[matchAt] as T
		if (quality(track) > quality(existing)) {
			unique[matchAt] = track
			duplicates.push(existing)
		} else {
			duplicates.push(track)
		}
	}

	return { unique: unique as T[], duplicates }
}
