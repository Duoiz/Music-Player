import * as FileSystem from 'expo-file-system/legacy'
import { Alert } from 'react-native'
import { getStreamUrl } from './api'
import { useDownloadStore } from '../stores/downloadStore'
import { logFailure, trackApi } from '../stores/apiLogStore'
import { isLocalTrackId } from '../utils/trackSource'
import type { Song, Track } from '../types'

const MAX_ATTEMPTS = 5
const RETRY_DELAY_MS = 2000
/** anything smaller is an error page, not a song */
const MIN_BYTES = 20_000

const downloadsDirectory = () => `${FileSystem.documentDirectory}downloads/`

async function fetchToFile(url: string, fileUri: string, onProgress: (p: number) => void): Promise<string> {
	const task = FileSystem.createDownloadResumable(
		url,
		fileUri,
		{
			headers: {
				'User-Agent':
					'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36',
				'x-download': 'true',
			},
		},
		({ totalBytesWritten, totalBytesExpectedToWrite }) => {
			// the server doesn't always say how big the file is
			if (totalBytesExpectedToWrite > 0) onProgress(totalBytesWritten / totalBytesExpectedToWrite)
		}
	)

	let lastError: unknown
	for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
		try {
			// resume where the last attempt stopped instead of starting over
			const result = attempt === 0 ? await task.downloadAsync() : await task.resumeAsync()
			if (result && (result.status === 200 || result.status === 206)) return result.uri
			throw Object.assign(new Error(`Download failed with status ${result?.status ?? 'unknown'}`), {
				status: result?.status,
			})
		} catch (error) {
			lastError = error
			if (attempt < MAX_ATTEMPTS - 1) await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
		}
	}
	throw lastError
}

/**
 * Downloads a song for offline playback.
 */
export async function downloadSong(song: Song | Track): Promise<boolean> {
	const store = useDownloadStore.getState()
	const songId = song.id
	// already on the phone, already saved, or already on its way
	if (isLocalTrackId(songId) || store.isDownloaded(songId) || store.activeDownloads[songId] !== undefined) {
		return false
	}

	const fileUri = `${downloadsDirectory()}${songId.replace(/[^A-Za-z0-9_-]/g, '_')}.audio`
	store.setDownloadProgress(songId, 0.01)

	try {
		const streamInfo = await getStreamUrl(songId)
		const savedUri = await trackApi('download', async () => {
			if (!streamInfo?.streamUrl) throw new Error('Failed to extract stream URL')
			await FileSystem.makeDirectoryAsync(downloadsDirectory(), { intermediates: true })
			const separator = streamInfo.streamUrl.includes('?') ? '&' : '?'
			const uri = await fetchToFile(
				`${streamInfo.streamUrl}${separator}download=true&full=true`,
				fileUri,
				(progress) => useDownloadStore.getState().setDownloadProgress(songId, progress)
			)
			const info = await FileSystem.getInfoAsync(uri)
			if (!info.exists || info.size < MIN_BYTES) throw new Error('Unexpected reply: downloaded file is too small')
			return uri
		})

		store.addDownloadedTrack({
			id: song.id,
			url: savedUri,
			title: song.title,
			artist: song.artist,
			artwork: ('thumbnail' in song ? song.thumbnail : song.artwork) || '',
			duration: song.duration,
			localFileUri: savedUri,
			downloadedAt: Date.now(),
		})
		return true
	} catch (error) {
		// leave no half-written file behind
		await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {})
		Alert.alert('Download failed', logFailure('download', error).message)
		return false
	} finally {
		useDownloadStore.getState().removeActiveDownload(songId)
	}
}

/**
 * Deletes a downloaded song from the file system and store.
 */
export async function deleteDownloadedSong(songId: string): Promise<boolean> {
	try {
		const localUri = useDownloadStore.getState().getLocalUri(songId)
		if (localUri) await FileSystem.deleteAsync(localUri, { idempotent: true })
		useDownloadStore.getState().removeDownloadedTrack(songId)
		return true
	} catch (error) {
		Alert.alert('Delete failed', logFailure('storage', error).message)
		return false
	}
}

/** Forgets downloads whose files have disappeared (cleared storage, failed moves). */
export async function pruneMissingDownloads(): Promise<void> {
	for (const track of useDownloadStore.getState().downloadedTracks) {
		try {
			const info = await FileSystem.getInfoAsync(track.localFileUri)
			if (!info.exists) {
				logFailure('storage', new Error(`Downloaded file is missing for ${track.id}`), { kind: 'not-found' })
				useDownloadStore.getState().removeDownloadedTrack(track.id)
			}
		} catch (error) {
			logFailure('storage', error)
		}
	}
}
