/** Rectangle sums for the walkthrough: where parts are on screen and where the card fits. */
import { designTransform } from '../../../canvas/contract'
import { copiesOf, outlineOf } from '../../../canvas/geometry'
import { resolveLayer, type CanvasLayer } from '../../../canvas/types'
import type { GuideRect } from '../../../stores/guideStore'

export type Rect = GuideRect

export const centreOf = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })

export const pad = (r: Rect, by: number): Rect => ({
	x: r.x - by,
	y: r.y - by,
	width: r.width + by * 2,
	height: r.height + by * 2,
})

/** at least this big, around the same middle */
export function grow(r: Rect, width: number, height: number): Rect {
	const c = centreOf(r)
	const w = Math.max(r.width, width)
	const h = Math.max(r.height, height)
	return { x: c.x - w / 2, y: c.y - h / 2, width: w, height: h }
}

export function clip(r: Rect, to: Rect): Rect {
	const x = Math.max(r.x, to.x)
	const y = Math.max(r.y, to.y)
	return {
		x,
		y,
		width: Math.max(0, Math.min(r.x + r.width, to.x + to.width) - x),
		height: Math.max(0, Math.min(r.y + r.height, to.y + to.height) - y),
	}
}

export function holds(r: Rect, point: { x: number; y: number }) {
	return point.x >= r.x && point.x <= r.x + r.width && point.y >= r.y && point.y <= r.y + r.height
}

const overlap = (a: Rect, b: Rect) => {
	const c = clip(a, b)
	return c.width * c.height
}

/** everything in `bounds` outside the holes, as separate rectangles */
export function around(bounds: Rect, holes: Rect[]): Rect[] {
	return holes.reduce<Rect[]>(
		(pieces, hole) =>
			pieces.flatMap((piece) => {
				const cut = clip(hole, piece)
				if (cut.width <= 0 || cut.height <= 0) return [piece]
				const below = cut.y + cut.height
				const after = cut.x + cut.width
				return [
					{ x: piece.x, y: piece.y, width: piece.width, height: cut.y - piece.y },
					{ x: piece.x, y: below, width: piece.width, height: piece.y + piece.height - below },
					{ x: piece.x, y: cut.y, width: cut.x - piece.x, height: cut.height },
					{ x: after, y: cut.y, width: piece.x + piece.width - after, height: cut.height },
				].filter((r) => r.width > 0.5 && r.height > 0.5)
			}),
		[bounds],
	)
}

/** the box around some layers, in design units */
export function designBox(layers: Partial<CanvasLayer>[]): Rect | null {
	let left = Infinity
	let top = Infinity
	let right = -Infinity
	let bottom = -Infinity
	for (const partial of layers) {
		const l = resolveLayer(partial)
		let hx: number
		let hy: number
		if (l.type === 'text') {
			// words rarely fill their box, so guess from what they say
			const letters = l.bind === 'time' || l.bind === 'left' ? 5 : l.bind ? 0 : l.text.length
			hx = (letters ? Math.min(l.w, letters * (l.size * 0.65 + l.spacing)) : l.w) / 2
			hy = Math.max(12, l.size * 1.3) / 2
		} else {
			const outline = outlineOf(l)
			hx = outline.hx
			hy = outline.hy
		}
		for (const copy of copiesOf(l)) {
			left = Math.min(left, copy.x - hx)
			right = Math.max(right, copy.x + hx)
			top = Math.min(top, copy.y - hy)
			bottom = Math.max(bottom, copy.y + hy)
		}
	}
	return left <= right ? { x: left, y: top, width: right - left, height: bottom - top } : null
}

/** a design box as it appears inside the canvas view */
export function onCanvas(box: Rect, canvas: Rect): Rect {
	const t = designTransform(canvas.width, canvas.height)
	return {
		x: canvas.x + t.offsetX + box.x * t.scale,
		y: canvas.y + t.offsetY + box.y * t.scale,
		width: box.width * t.scale,
		height: box.height * t.scale,
	}
}

/** how far from the top the card should sit so that it hides as little of the targets as possible */
export function cardTop(
	screen: Rect,
	height: number,
	insets: { top: number; bottom: number },
	keepClear: Rect[],
): number {
	const highest = insets.top + 8
	const lowest = Math.max(highest, screen.height - insets.bottom - height - 8)
	const target = keepClear[0]
	const tries = [lowest, highest]
	if (target) tries.push(target.y - height - 14, target.y + target.height + 14)

	let best = lowest
	let hidden = Infinity
	for (const y of tries) {
		if (y < highest || y > lowest) continue
		const card = { x: 12, y, width: screen.width - 24, height }
		// the first rect is the one being touched, so it counts most
		const cost = keepClear.reduce((sum, r, i) => sum + overlap(card, r) * (i === 0 ? 3 : 1), 0)
		if (cost < hidden) {
			best = y
			hidden = cost
		}
	}
	return best
}
