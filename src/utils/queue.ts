/** Queue arithmetic used by the player. Pure, so it can be tested on its own. */

/** The native player handles a few hundred tracks well; larger lists are windowed. */
export const MAX_QUEUE = 300
const KEPT_BEHIND = 50

/** The slice of a long list to load around the chosen song. */
export function windowQueue<T>(items: T[], index: number, max: number = MAX_QUEUE): { items: T[]; index: number } {
	if (items.length <= max) return { items, index }
	const start = Math.max(0, Math.min(index - Math.min(KEPT_BEHIND, max - 1), items.length - max))
	return { items: items.slice(start, start + max), index: index - start }
}

export function shuffled<T>(items: T[], random: () => number = Math.random): T[] {
	const copy = items.slice()
	for (let i = copy.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1))
		;[copy[i], copy[j]] = [copy[j], copy[i]]
	}
	return copy
}

/** Next position in the queue, or null when playback should stop. */
export function stepIndex(current: number, step: 1 | -1, length: number, wrap: boolean): number | null {
	if (length === 0 || current < 0) return null
	const next = current + step
	if (next >= 0 && next < length) return next
	return wrap ? (next + length) % length : null
}
