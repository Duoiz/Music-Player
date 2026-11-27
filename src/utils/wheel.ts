export function clampIndex(index: number, count: number): number {
	if (count <= 0 || !Number.isFinite(index)) return 0
	return Math.min(count - 1, Math.max(0, Math.round(index)))
}

/** The three letters shown on a letter dial are drawn from these. */
export const DIAL_LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')]

export function letterOf(text: string): string {
	const first = text.trim().charAt(0).toUpperCase()
	return first >= 'A' && first <= 'Z' ? first : '#'
}

export interface LetterIndex {
	/** letters that actually have entries, in order */
	letters: string[]
	/** first list position of each of those letters */
	firstIndex: Record<string, number>
}

/** Builds the letter dial for a list already sorted by `nameOf`. */
export function buildLetterIndex<T>(items: T[], nameOf: (item: T) => string): LetterIndex {
	const firstIndex: Record<string, number> = {}
	items.forEach((item, i) => {
		const letter = letterOf(nameOf(item))
		if (firstIndex[letter] === undefined) firstIndex[letter] = i
	})
	const letters = DIAL_LETTERS.filter((l) => firstIndex[l] !== undefined)
	return { letters, firstIndex }
}
