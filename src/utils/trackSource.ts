/** Where a track's audio comes from. Pure, so it can be tested on its own. */

/** Songs found on the phone have ids from the scanner; everything else is streamed. */
export function isLocalTrackId(id: string): boolean {
	return id.startsWith('local_')
}

interface Resolvable {
	id: string
	url?: string
}

/**
 * The address to play, preferring copies already on the phone:
 * a downloaded file, then a scanned file, then the backend's audio proxy
 * (which fetches the stream on demand, so whole queues can be loaded up front).
 */
export function resolveTrackUrl(track: Resolvable, downloadedUri: string | undefined, apiBase: string): string {
	if (downloadedUri) return downloadedUri
	if (isLocalTrackId(track.id)) return track.url ?? ''
	if (track.url && /^(file|content):/i.test(track.url)) return track.url
	return `${apiBase.replace(/\/+$/, '')}/api/proxy/${encodeURIComponent(track.id)}`
}
