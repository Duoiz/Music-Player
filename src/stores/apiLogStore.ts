import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {
	ApiName,
	ErrorKind,
	FriendlyError,
	classifyError,
	errorText,
	redactDetail,
	statusOf,
} from '../logging/errors'

export interface ApiErrorEntry {
	id: string
	api: ApiName
	kind: ErrorKind
	/** technical description, for the admin screen only */
	detail: string
	status?: number
	durationMs?: number
	at: number
	/** identical errors in a row are counted instead of repeated */
	count: number
}

export interface ApiStats {
	calls: number
	failures: number
	totalMs: number
	lastSuccessAt?: number
}

interface ApiLogStore {
	errors: ApiErrorEntry[]
	stats: Partial<Record<ApiName, ApiStats>>
	recordSuccess: (api: ApiName, durationMs: number) => void
	recordError: (api: ApiName, error: unknown, extra?: { durationMs?: number; kind?: ErrorKind }) => ErrorKind
	clear: (api?: ApiName) => void
}

const MAX_ERRORS = 150
/** identical errors this close together are merged */
const MERGE_WINDOW_MS = 60_000

const emptyStats: ApiStats = { calls: 0, failures: 0, totalMs: 0 }

export const useApiLogStore = create<ApiLogStore>()(
	persist(
		(set) => ({
			errors: [],
			stats: {},

			recordSuccess: (api, durationMs) =>
				set((s) => {
					const current = s.stats[api] ?? emptyStats
					return {
						stats: {
							...s.stats,
							[api]: {
								...current,
								calls: current.calls + 1,
								totalMs: current.totalMs + durationMs,
								lastSuccessAt: Date.now(),
							},
						},
					}
				}),

			recordError: (api, error, extra) => {
				const kind = extra?.kind ?? classifyError(error)
				const detail = redactDetail(errorText(error))
				set((s) => {
					const now = Date.now()
					const current = s.stats[api] ?? emptyStats
					const stats = {
						...s.stats,
						[api]: {
							...current,
							calls: current.calls + 1,
							failures: current.failures + 1,
							totalMs: current.totalMs + (extra?.durationMs ?? 0),
						},
					}
					const repeat = s.errors.find(
						(e) => e.api === api && e.kind === kind && e.detail === detail && now - e.at < MERGE_WINDOW_MS
					)
					const entry: ApiErrorEntry = repeat
						? { ...repeat, at: now, count: repeat.count + 1 }
						: {
								id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
								api,
								kind,
								detail,
								status: statusOf(error),
								durationMs: extra?.durationMs,
								at: now,
								count: 1,
							}
					const others = s.errors.filter((e) => e.id !== entry.id)
					return { stats, errors: [entry, ...others].slice(0, MAX_ERRORS) }
				})
				return kind
			},

			clear: (api) =>
				set((s) =>
					api
						? { errors: s.errors.filter((e) => e.api !== api), stats: { ...s.stats, [api]: undefined } }
						: { errors: [], stats: {} }
				),
		}),
		{
			name: 'api-log-storage',
			storage: createJSONStorage(() => AsyncStorage),
		}
	)
)

/** Writes a failure to the admin log and returns the error to show or throw. */
export function logFailure(api: ApiName, error: unknown, extra?: { durationMs?: number; kind?: ErrorKind }): FriendlyError {
	if (error instanceof FriendlyError) return error
	console.warn(`[${api}]`, errorText(error))
	const kind = useApiLogStore.getState().recordError(api, error, extra)
	return new FriendlyError(api, kind)
}

/** Runs a call, records how it went, and replaces any failure with a friendly error. */
export async function trackApi<T>(api: ApiName, call: () => Promise<T>): Promise<T> {
	const startedAt = Date.now()
	try {
		const result = await call()
		useApiLogStore.getState().recordSuccess(api, Date.now() - startedAt)
		return result
	} catch (error) {
		throw logFailure(api, error, { durationMs: Date.now() - startedAt })
	}
}
