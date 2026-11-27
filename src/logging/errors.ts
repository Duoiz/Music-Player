/**
 * Turns raw failures into a category for the admin log and a plain sentence for
 * the listener. Pure, so it can be tested on its own.
 */

export type ApiName =
	| 'search'
	| 'stream'
	| 'spectrum'
	| 'download'
	| 'scan'
	| 'storage'
	| 'playback'
	| 'audiofx'
	| 'themes'

export type ErrorKind =
	| 'offline'
	| 'timeout'
	| 'server'
	| 'not-found'
	| 'rate-limited'
	| 'bad-response'
	| 'permission'
	| 'storage'
	| 'unsupported'
	| 'unknown'

export interface ApiDefinition {
	id: ApiName
	name: string
	about: string
	/** finishes the sentence "Couldn't ..." */
	action: string
}

/** Three groups of three, shown that way on the admin screen. */
export const API_GROUPS: { id: 'online' | 'files' | 'sound'; name: string; apis: ApiDefinition[] }[] = [
	{
		id: 'online',
		name: 'Online',
		apis: [
			{ id: 'search', name: 'Search', about: 'GET /api/search', action: 'search for music' },
			{ id: 'stream', name: 'Stream', about: 'GET /api/stream', action: 'load that song' },
			{ id: 'spectrum', name: 'Spectrum', about: 'GET /api/spectrum', action: 'load the visualizer data' },
		],
	},
	{
		id: 'files',
		name: 'Files',
		apis: [
			{ id: 'download', name: 'Downloads', about: 'Offline copies', action: 'download that song' },
			{ id: 'scan', name: 'Phone scan', about: 'Android MediaStore', action: 'scan your phone' },
			{ id: 'storage', name: 'Saved data', about: 'On-device storage', action: 'save your library' },
		],
	},
	{
		id: 'sound',
		name: 'Sound',
		apis: [
			{ id: 'playback', name: 'Playback', about: 'Audio player', action: 'play that song' },
			{ id: 'audiofx', name: 'Equalizer', about: 'Android audio effects', action: 'change the sound' },
			{ id: 'themes', name: 'Themes', about: 'GET /api/themes', action: 'load community skins' },
		],
	},
]

export const API_DEFINITIONS: ApiDefinition[] = API_GROUPS.flatMap((g) => g.apis)

export const ERROR_LABELS: Record<ErrorKind, string> = {
	offline: 'No connection',
	timeout: 'Timed out',
	server: 'Server error',
	'not-found': 'Not found',
	'rate-limited': 'Too many requests',
	'bad-response': 'Unreadable reply',
	permission: 'Permission denied',
	storage: 'Storage problem',
	unsupported: 'Not supported',
	unknown: 'Unexpected error',
}

const REASONS: Record<ErrorKind, string> = {
	offline: 'Check your internet connection.',
	timeout: 'The server took too long. Try again in a moment.',
	server: 'The music server is having trouble. Try again shortly.',
	'not-found': "It isn't available any more.",
	'rate-limited': 'Too many requests at once. Wait a minute and retry.',
	'bad-response': 'The server sent something unexpected.',
	permission: 'The app needs permission to do that.',
	storage: 'Check that your phone has free space.',
	unsupported: "This phone or app build doesn't support it.",
	unknown: 'Please try again.',
}

export function errorText(error: unknown): string {
	if (error instanceof Error) return error.message
	if (typeof error === 'string') return error
	try {
		return JSON.stringify(error) ?? 'Unknown error'
	} catch {
		return 'Unknown error'
	}
}

export function statusOf(error: unknown): number | undefined {
	const status = (error as { status?: unknown } | null)?.status
	if (typeof status === 'number') return status
	const match = /\b(?:status|error:?)\s*(\d{3})\b/i.exec(errorText(error))
	return match ? Number(match[1]) : undefined
}

export function classifyError(error: unknown): ErrorKind {
	const status = statusOf(error)
	if (status === 404 || status === 410) return 'not-found'
	if (status === 429) return 'rate-limited'
	if (status !== undefined && status >= 500) return 'server'

	const text = `${(error as { name?: string })?.name ?? ''} ${(error as { code?: string })?.code ?? ''} ${errorText(error)}`
	if (/abort|timed? ?out|ETIMEDOUT/i.test(text)) return 'timeout'
	if (/network request failed|unable to resolve host|ENOTFOUND|ECONNREFUSED|ECONNRESET|offline|failed to connect/i.test(text)) {
		return 'offline'
	}
	if (/permission|EACCES|denied/i.test(text)) return 'permission'
	if (/ENOSPC|no space|disk full|row too big|SQLITE_FULL|cursor ?window|could not (write|read) file/i.test(text)) {
		return 'storage'
	}
	if (/JSON|unexpected (token|character|end)|parse/i.test(text)) return 'bad-response'
	if (/not (supported|available|found on native)|unsupported|undefined is not a function/i.test(text)) return 'unsupported'
	return 'unknown'
}

/** An error whose message is safe to show a listener. */
export class FriendlyError extends Error {
	readonly kind: ErrorKind
	readonly api: ApiName

	constructor(api: ApiName, kind: ErrorKind) {
		super(friendlyMessage(api, kind))
		this.name = 'FriendlyError'
		this.api = api
		this.kind = kind
	}
}

export function friendlyMessage(api: ApiName, kind: ErrorKind): string {
	const action = API_DEFINITIONS.find((d) => d.id === api)?.action ?? 'do that'
	return `Couldn't ${action}. ${REASONS[kind]}`
}

/** Removes query strings and long tokens before something is written to the log. */
export function redactDetail(detail: string): string {
	return detail
		.replace(/\/\/[^/\s:@"']+:[^/\s@"']+@/g, '//[hidden]@')
		.replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/gi, '$1')
		.replace(/(\/api\/[a-z]+)\?[^\s]*/gi, '$1')
		.replace(/[A-Za-z0-9_-]{40,}/g, '[…]')
		.slice(0, 300)
}
