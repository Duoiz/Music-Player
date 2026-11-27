import { NativeModules, PermissionsAndroid, Platform } from 'react-native'
import { logFailure, useApiLogStore } from '../stores/apiLogStore'
import type { Track } from '../types'

const { MediaScannerModule } = NativeModules

/**
 * - ok: tracks holds what is on the phone (it may be empty)
 * - denied: permission refused this time
 * - blocked: permission refused for good; only Settings can change it
 * - unavailable: this app build has no scanner
 * - error: the scan failed
 */
export type ScanStatus = 'ok' | 'denied' | 'blocked' | 'unavailable' | 'error'

export interface ScanResult {
	status: ScanStatus
	tracks: Track[]
	message?: string
}

async function requestMediaPermission(): Promise<'ok' | 'denied' | 'blocked'> {
	const modern = typeof Platform.Version === 'number' && Platform.Version >= 33
	const permission = modern
		? PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO
		: PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE

	if (await PermissionsAndroid.check(permission)) return 'ok'
	const answer = await PermissionsAndroid.request(permission, {
		title: 'Find the music on your phone',
		message: 'Allow access to audio files so MP3 and other songs can be listed and played.',
		buttonPositive: 'Allow',
		buttonNegative: 'Not now',
	})
	if (answer === PermissionsAndroid.RESULTS.GRANTED) return 'ok'
	return answer === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied'
}

interface NativeTrack {
	id?: string
	url?: string
	filePath?: string
	title?: string
	artist?: string
	album?: string
	genre?: string
	folder?: string
	duration?: number
	artwork?: string
	size?: number
}

export function toTrack(item: NativeTrack, index: number): Track {
	const path = item.filePath || undefined
	const parts = (path ?? '').split('/').filter(Boolean)
	return {
		id: item.id || `local_${path ?? index}`,
		url: item.url || path || '',
		title: item.title?.trim() || 'Unknown Title',
		artist: item.artist?.trim() || 'Unknown Artist',
		album: item.album?.trim() || 'Unknown Album',
		genre: item.genre?.trim() || undefined,
		folder: item.folder || parts[parts.length - 2] || undefined,
		duration: item.duration || 0,
		artwork: item.artwork || '',
		size: item.size,
		filePath: path,
	}
}

/** Lists the audio files on the phone. Never throws; the status says what happened. */
export async function scanDeviceAudio(): Promise<ScanResult> {
	if (Platform.OS !== 'android' || !MediaScannerModule?.scanAudioFiles) {
		logFailure('scan', new Error('MediaScannerModule is not part of this build'), { kind: 'unsupported' })
		return { status: 'unavailable', tracks: [] }
	}

	const startedAt = Date.now()
	try {
		const permission = await requestMediaPermission()
		if (permission !== 'ok') {
			logFailure('scan', new Error(`Audio permission ${permission}`), { kind: 'permission' })
			return { status: permission, tracks: [] }
		}
		const found: NativeTrack[] = await MediaScannerModule.scanAudioFiles()
		const tracks = (Array.isArray(found) ? found : []).map(toTrack).filter((t) => t.url)
		useApiLogStore.getState().recordSuccess('scan', Date.now() - startedAt)
		return { status: 'ok', tracks }
	} catch (error) {
		const friendly = logFailure('scan', error, { durationMs: Date.now() - startedAt })
		return { status: 'error', tracks: [], message: friendly.message }
	}
}
