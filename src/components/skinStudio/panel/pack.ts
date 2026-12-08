/** Fits tiles of different sizes into a four-column grid, first free spot first. Pure. */

export const COLUMNS = 4

export interface Cell {
	col: number
	row: number
	w: number
	h: number
}

export function pack(spans: [number, number][]): { cells: Cell[]; rows: number } {
	const taken: boolean[][] = []
	const free = (col: number, row: number, w: number, h: number) => {
		for (let r = row; r < row + h; r++)
			for (let c = col; c < col + w; c++) if (taken[r]?.[c]) return false
		return true
	}
	const cells = spans.map(([w, h]) => {
		const wide = Math.max(1, Math.min(COLUMNS, w))
		for (let row = 0; ; row++)
			for (let col = 0; col <= COLUMNS - wide; col++) {
				if (!free(col, row, wide, h)) continue
				for (let r = row; r < row + h; r++) {
					taken[r] ??= []
					for (let c = col; c < col + wide; c++) taken[r][c] = true
				}
				return { col, row, w: wide, h }
			}
	})
	return { cells, rows: taken.length }
}
