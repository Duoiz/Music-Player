import type { Track } from '../types'

/** Three categories, matching the three cards on the health screen. */
export type LibraryIssueKind = 'broken' | 'missing-info' | 'duplicate'

export interface LibraryIssue {
	kind: LibraryIssueKind
	track: Track
	detail: string
}

const MIN_SONG_SECONDS = 20
const UNKNOWN = /^unknown( title| artist)?$/i

/**
 * Flags songs that are probably broken or messy. Pure and synchronous so it can run on
 * thousands of tracks. Durations from the scanner are in seconds.
 * @param duplicates extra copies the scan set aside
 */
export function analyzeLibrary(tracks: Track[], duplicates: Track[] = []): LibraryIssue[] {
	const issues: LibraryIssue[] = []

	for (const track of tracks) {
		if (!track.url) {
			issues.push({ kind: 'broken', track, detail: 'No file location' })
			continue
		}
		if (!track.duration || track.duration <= 0) {
			issues.push({ kind: 'broken', track, detail: 'Zero length, file may be corrupt' })
		} else if (track.duration < MIN_SONG_SECONDS) {
			issues.push({ kind: 'broken', track, detail: `${Math.round(track.duration)}s, likely a ringtone or clip` })
		}

		if (!track.title || UNKNOWN.test(track.title) || !track.artist || UNKNOWN.test(track.artist)) {
			issues.push({ kind: 'missing-info', track, detail: 'Missing title or artist' })
		}
	}

	for (const track of duplicates) {
		issues.push({ kind: 'duplicate', track, detail: track.filePath ?? 'Extra copy, hidden from lists' })
	}

	return issues
}

export const ISSUE_LABELS: Record<LibraryIssueKind, string> = {
	broken: 'Broken',
	'missing-info': 'Missing info',
	duplicate: 'Extra copies',
}
